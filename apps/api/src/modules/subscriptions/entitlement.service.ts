import { prisma } from "../../lib/prisma.js";
import type { PlanTier } from "@mediaflow/types";

export interface EffectiveEntitlement {
  tier: PlanTier;
  planName: string;
  dailyJobLimit: number;
  maxUploadSizeMb: number;
  storageQuotaMb: number;
  queuePriority: number;
  retentionHours: number;
  subscriptionId: string | null;
  subscriptionStatus: string | null;
  currentPeriodEnd: Date | null;
}

export async function resolveUserEntitlement(userId: string): Promise<EffectiveEntitlement> {
  const now = new Date();
  const activeSub = await prisma.subscription.findFirst({
    where: {
      userId,
      status: { in: ["ACTIVE", "TRIALING"] },
      currentPeriodEnd: { gt: now }
    },
    include: { plan: true },
    orderBy: { currentPeriodEnd: "desc" }
  });

  if (activeSub?.plan && activeSub.plan.isActive) {
    return {
      tier: activeSub.plan.tier as PlanTier,
      planName: activeSub.plan.name,
      dailyJobLimit: activeSub.plan.dailyJobLimit,
      maxUploadSizeMb: activeSub.plan.maxUploadSizeMb,
      storageQuotaMb: activeSub.plan.storageQuotaMb,
      queuePriority: activeSub.plan.queuePriority,
      retentionHours: activeSub.plan.retentionHours,
      subscriptionId: activeSub.id,
      subscriptionStatus: activeSub.status,
      currentPeriodEnd: activeSub.currentPeriodEnd
    };
  }

  const freePlan = await prisma.subscriptionPlan.findUnique({ where: { tier: "FREE" } });
  return {
    tier: "FREE",
    planName: freePlan?.name ?? "Free",
    dailyJobLimit: freePlan?.dailyJobLimit ?? 10,
    maxUploadSizeMb: freePlan?.maxUploadSizeMb ?? 100,
    storageQuotaMb: freePlan?.storageQuotaMb ?? 500,
    queuePriority: freePlan?.queuePriority ?? 5,
    retentionHours: freePlan?.retentionHours ?? 12,
    subscriptionId: null,
    subscriptionStatus: null,
    currentPeriodEnd: null
  };
}
