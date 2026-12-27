import type { FastifyInstance } from "fastify";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../lib/errors.js";
import { resolveUserEntitlement } from "./entitlement.service.js";

export async function subscriptionsRoutes(fastify: FastifyInstance) {
  fastify.get("/plans", async () => {
    const plans = await prisma.subscriptionPlan.findMany({
      where: { isActive: true },
      orderBy: { priceInrMonthly: "asc" }
    });
    return { items: plans };
  });

  fastify.get("/me", { preHandler: [fastify.authenticate] }, async (req) => {
    const entitlement = await resolveUserEntitlement(req.auth!.userId);
    const payments = await prisma.paymentTransaction.findMany({
      where: { userId: req.auth!.userId },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: {
        id: true,
        provider: true,
        amountPaise: true,
        currency: true,
        status: true,
        createdAt: true
      }
    });
    return {
      entitlement,
      payments: payments.map((p) => ({
        ...p,
        createdAt: p.createdAt.toISOString()
      }))
    };
  });

  fastify.post("/cancel", { preHandler: [fastify.authenticate] }, async (req) => {
    const activeSub = await prisma.subscription.findFirst({
      where: {
        userId: req.auth!.userId,
        status: { in: ["ACTIVE", "TRIALING"] }
      },
      orderBy: { currentPeriodEnd: "desc" }
    });
    if (!activeSub) {
      throw AppError.badRequest("No active paid subscription to cancel.");
    }
    const updated = await prisma.subscription.update({
      where: { id: activeSub.id },
      data: { cancelAtPeriodEnd: true, cancelledAt: new Date() }
    });
    return {
      subscription: updated,
      message: "Subscription will remain active until the end of your current billing period."
    };
  });
}
