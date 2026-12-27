"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Check, Loader2 } from "lucide-react";
import type { PlanConfig } from "@mediaflow/types";
import { apiFetch } from "@/lib/api";
import { useAuth, useToast } from "@/components/providers";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

const FALLBACK_PLANS: PlanConfig[] = [
  {
    id: "free",
    tier: "FREE",
    name: "Free",
    description: "Essential tools for personal, authorized media workflows.",
    priceInrMonthly: 0,
    priceInrYearly: 0,
    dailyJobLimit: 10,
    maxUploadSizeMb: 100,
    storageQuotaMb: 500,
    queuePriority: 5,
    retentionHours: 12,
    features: ["10 jobs / day", "100 MB max file size", "500 MB temporary storage", "12-hour retention"],
    isActive: true
  },
  {
    id: "pro",
    tier: "PRO",
    name: "Pro",
    description: "Higher quotas and priority processing for creators.",
    priceInrMonthly: 299,
    priceInrYearly: 2990,
    dailyJobLimit: 100,
    maxUploadSizeMb: 500,
    storageQuotaMb: 5120,
    queuePriority: 2,
    retentionHours: 48,
    features: ["100 jobs / day", "500 MB max file size", "5 GB temporary storage", "Priority worker queue", "48-hour retention"],
    isActive: true
  },
  {
    id: "premium",
    tier: "PREMIUM",
    name: "Premium",
    description: "For teams and studios running high-volume authorized media workflows.",
    priceInrMonthly: 799,
    priceInrYearly: 7990,
    dailyJobLimit: 500,
    maxUploadSizeMb: 2048,
    storageQuotaMb: 25600,
    queuePriority: 1,
    retentionHours: 168,
    features: ["500 jobs / day", "2 GB max file size", "25 GB temporary storage", "Top queue priority", "7-day retention"],
    isActive: true
  }
];

export default function PricingPage() {
  const { user, refetchUser } = useAuth();
  const { pushToast } = useToast();
  const router = useRouter();
  const [interval, setInterval] = useState<"MONTHLY" | "YEARLY">("MONTHLY");
  const [busyTier, setBusyTier] = useState<string | null>(null);

  const plansQuery = useQuery({
    queryKey: ["plans"],
    queryFn: () => apiFetch<{ items: PlanConfig[] }>("/subscriptions/plans")
  });

  const plans = plansQuery.data?.items?.length ? plansQuery.data.items : FALLBACK_PLANS;

  async function handleCheckout(tier: "PRO" | "PREMIUM") {
    if (!user) {
      pushToast("Please log in before subscribing.", "info");
      router.push("/auth/login");
      return;
    }
    setBusyTier(tier);
    try {
      const order = await apiFetch<{
        orderId: string;
        keyId: string;
        amountPaise: number;
        currency: string;
        planName: string;
      }>("/payments/checkout", {
        method: "POST",
        body: JSON.stringify({ planTier: tier, interval, provider: "RAZORPAY" })
      });

      const loaded = await loadRazorpayScript();
      if (!loaded || !window.Razorpay) {
        pushToast("Could not load Razorpay Checkout SDK. Check your internet connection.", "error");
        return;
      }

      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: order.amountPaise,
        currency: order.currency,
        name: "MediaFlow",
        description: `${order.planName} Plan (${interval.toLowerCase()})`,
        order_id: order.orderId,
        prefill: { name: user.fullName, email: user.email },
        theme: { color: "#1685e8" },
        handler: async (resp: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            await apiFetch("/payments/razorpay/verify", {
              method: "POST",
              body: JSON.stringify({
                razorpayOrderId: resp.razorpay_order_id,
                razorpayPaymentId: resp.razorpay_payment_id,
                razorpaySignature: resp.razorpay_signature
              })
            });
            refetchUser();
            pushToast(`Subscription activated: ${order.planName}!`, "success");
            router.push("/dashboard");
          } catch (err) {
            pushToast(err instanceof Error ? err.message : "Payment verification failed.", "error");
          }
        }
      });
      rzp.open();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Checkout unavailable.", "error");
    } finally {
      setBusyTier(null);
    }
  }

  return (
    <div className="py-12">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="text-3xl font-black tracking-tight sm:text-5xl">Simple, transparent pricing</h1>
        <p className="mt-3 text-sm text-[var(--mf-muted)]">
          All quotas and prices are server-enforced and configurable by administrators. Web billing
          uses Razorpay (INR); Android in-app subscriptions use Google Play Billing.
        </p>

        <div className="mt-6 inline-flex rounded-2xl border border-[var(--mf-line)] bg-[var(--mf-panel)] p-1">
          <button
            type="button"
            onClick={() => setInterval("MONTHLY")}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              interval === "MONTHLY" ? "bg-[var(--mf-blue)] text-white" : "text-[var(--mf-muted)]"
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setInterval("YEARLY")}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              interval === "YEARLY" ? "bg-[var(--mf-blue)] text-white" : "text-[var(--mf-muted)]"
            }`}
          >
            Yearly (save ~17%)
          </button>
        </div>
      </div>

      <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
        {plans.map((plan) => {
          const price = interval === "YEARLY" ? plan.priceInrYearly : plan.priceInrMonthly;
          const highlighted = plan.tier === "PRO";
          return (
            <article
              key={plan.tier}
              className={`mf-card flex flex-col justify-between rounded-3xl p-6 ${
                highlighted ? "ring-2 ring-[#1685e8]" : ""
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-extrabold">{plan.name}</h2>
                  {highlighted && (
                    <span className="rounded-full bg-[var(--mf-soft)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--mf-blue)]">
                      Popular
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-xs text-[var(--mf-muted)]">{plan.description}</p>
                <p className="mt-5 text-4xl font-black tracking-tight">
                  ₹{price}
                  <span className="text-xs font-semibold text-[var(--mf-muted)]">
                    /{interval === "YEARLY" ? "year" : "month"}
                  </span>
                </p>

                <ul className="mt-6 space-y-2.5 text-xs">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--mf-blue)]" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-7">
                {plan.tier === "FREE" ? (
                  <Link
                    href={user ? "/dashboard" : "/auth/register"}
                    className="block w-full rounded-xl border border-[var(--mf-line)] py-2.5 text-center text-sm font-bold hover:border-[var(--mf-blue)]"
                  >
                    {user ? "Current / Free tier" : "Start free"}
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled={busyTier === plan.tier}
                    onClick={() => void handleCheckout(plan.tier as "PRO" | "PREMIUM")}
                    className="mf-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold disabled:opacity-60"
                  >
                    {busyTier === plan.tier && <Loader2 className="h-4 w-4 animate-spin" />}
                    Choose {plan.name}
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
