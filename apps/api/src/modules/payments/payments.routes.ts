import type { FastifyInstance } from "fastify";
import {
  checkoutSchema,
  verifyGooglePlaySchema,
  verifyRazorpaySchema
} from "@mediaflow/validation";
import { prisma } from "../../lib/prisma.js";
import { getEnv } from "../../config/env.js";
import { AppError } from "../../lib/errors.js";
import { verifyRazorpayHmac } from "../../lib/crypto.js";

function computePeriodEnd(interval: "MONTHLY" | "YEARLY"): Date {
  const days = interval === "YEARLY" ? 365 : 30;
  return new Date(Date.now() + days * 86400 * 1000);
}

export async function paymentsRoutes(fastify: FastifyInstance) {
  fastify.post("/checkout", { preHandler: [fastify.authenticate] }, async (req) => {
    const data = checkoutSchema.parse(req.body);
    const plan = await prisma.subscriptionPlan.findUnique({
      where: { tier: data.planTier }
    });
    if (!plan || !plan.isActive) {
      throw AppError.notFound("Selected subscription plan is not available.");
    }

    const amountInr = data.interval === "YEARLY" ? plan.priceInrYearly : plan.priceInrMonthly;
    const amountPaise = amountInr * 100;

    if (data.provider === "GOOGLE_PLAY") {
      return {
        provider: "GOOGLE_PLAY",
        productId: `mediaflow_${plan.tier.toLowerCase()}_${data.interval.toLowerCase()}`,
        message: "Complete the purchase using Google Play Billing in the Android app, then verify the purchase token at /payments/google-play/verify."
      };
    }

    const env = getEnv();
    if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
      throw AppError.unavailable(
        "Razorpay is not configured. Set RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, and RAZORPAY_WEBHOOK_SECRET in backend environment variables."
      );
    }

    const authHeader = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString("base64");
    const orderRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${authHeader}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt: `mf_${req.auth!.userId.slice(0, 8)}_${Date.now()}`,
        notes: {
          userId: req.auth!.userId,
          planTier: plan.tier,
          interval: data.interval
        }
      })
    });

    if (!orderRes.ok) {
      const errBody = await orderRes.text().catch(() => "");
      throw AppError.unavailable(`Razorpay order creation failed: ${errBody}`);
    }

    const order = (await orderRes.json()) as { id: string; amount: number; currency: string };
    await prisma.paymentTransaction.create({
      data: {
        userId: req.auth!.userId,
        provider: "RAZORPAY",
        externalOrderId: order.id,
        amountPaise: order.amount,
        currency: order.currency,
        status: "PENDING",
        rawPayload: { planTier: plan.tier, interval: data.interval }
      }
    });

    return {
      provider: "RAZORPAY",
      keyId: env.RAZORPAY_KEY_ID,
      orderId: order.id,
      amountPaise: order.amount,
      currency: order.currency,
      planName: plan.name,
      interval: data.interval
    };
  });

  fastify.post("/razorpay/verify", { preHandler: [fastify.authenticate] }, async (req) => {
    const data = verifyRazorpaySchema.parse(req.body);
    const env = getEnv();
    if (!env.RAZORPAY_KEY_SECRET) {
      throw AppError.unavailable("Razorpay secret is not configured.");
    }

    const valid = verifyRazorpayHmac(
      `${data.razorpayOrderId}|${data.razorpayPaymentId}`,
      data.razorpaySignature,
      env.RAZORPAY_KEY_SECRET
    );
    if (!valid) {
      throw AppError.badRequest("Invalid payment signature.");
    }

    const tx = await prisma.paymentTransaction.findUnique({
      where: { externalOrderId: data.razorpayOrderId }
    });
    if (!tx || tx.userId !== req.auth!.userId) {
      throw AppError.notFound("Payment order not found.");
    }

    const meta = (tx.rawPayload as { planTier?: "PRO" | "PREMIUM"; interval?: "MONTHLY" | "YEARLY" } | null) ?? {};
    const plan = await prisma.subscriptionPlan.findUnique({
      where: { tier: meta.planTier ?? "PRO" }
    });
    if (!plan) throw AppError.notFound("Plan not found.");

    const now = new Date();
    const interval = meta.interval ?? "MONTHLY";
    const sub = await prisma.subscription.create({
      data: {
        userId: req.auth!.userId,
        planId: plan.id,
        provider: "RAZORPAY",
        externalSubscriptionId: data.razorpayPaymentId,
        status: "ACTIVE",
        interval,
        currentPeriodStart: now,
        currentPeriodEnd: computePeriodEnd(interval)
      }
    });

    await prisma.paymentTransaction.update({
      where: { id: tx.id },
      data: {
        status: "SUCCEEDED",
        externalPaymentId: data.razorpayPaymentId,
        subscriptionId: sub.id
      }
    });

    return { verified: true, subscription: sub };
  });

  // Razorpay Webhook with raw HMAC-SHA256 verification
  fastify.post("/webhooks/razorpay", async (req, reply) => {
    const env = getEnv();
    const signature = req.headers["x-razorpay-signature"];
    if (!env.RAZORPAY_WEBHOOK_SECRET || typeof signature !== "string") {
      return reply.status(400).send({ error: "Webhook verification not configured or signature missing." });
    }
    const rawBody = JSON.stringify(req.body);
    if (!verifyRazorpayHmac(rawBody, signature, env.RAZORPAY_WEBHOOK_SECRET)) {
      return reply.status(401).send({ error: "Invalid webhook signature." });
    }

    const event = req.body as {
      event?: string;
      payload?: { payment?: { entity?: { id?: string; order_id?: string; status?: string } } };
    };
    const payment = event.payload?.payment?.entity;
    if (event.event === "payment.failed" && payment?.order_id) {
      await prisma.paymentTransaction.updateMany({
        where: { externalOrderId: payment.order_id },
        data: { status: "FAILED", externalPaymentId: payment.id }
      });
    }
    return { received: true };
  });

  // Google Play Billing verification adapter
  fastify.post("/google-play/verify", { preHandler: [fastify.authenticate] }, async (req) => {
    verifyGooglePlaySchema.parse(req.body);
    const env = getEnv();
    if (!env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON_BASE64) {
      throw AppError.unavailable(
        "Google Play Developer API credentials are not configured. Set GOOGLE_PLAY_SERVICE_ACCOUNT_JSON_BASE64 to enable server-side purchase token verification."
      );
    }
    // Implementation note: exchange service account JWT for androidpublisher OAuth token
    // and call purchases.subscriptionsv2.get(packageName, purchaseToken).
    throw AppError.unavailable(
      "Google Play Developer API verification requires an active Play Console product mapping and service account test run."
    );
  });
}
