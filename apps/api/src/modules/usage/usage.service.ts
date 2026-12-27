import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../lib/errors.js";
import { resolveUserEntitlement } from "../subscriptions/entitlement.service.js";

function todayUtcDate(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export async function getUserStorageBytes(userId: string): Promise<bigint> {
  const agg = await prisma.mediaFile.aggregate({
    where: { userId, deletedAt: null },
    _sum: { sizeBytes: true }
  });
  return agg._sum.sizeBytes ?? BigInt(0);
}

export async function getTodayJobCount(userId: string): Promise<number> {
  const record = await prisma.usageRecord.findUnique({
    where: {
      userId_usageDate: { userId, usageDate: todayUtcDate() }
    },
    select: { jobsCount: true }
  });
  return record?.jobsCount ?? 0;
}

export async function assertJobQuotaAvailable(userId: string) {
  const entitlement = await resolveUserEntitlement(userId);
  const used = await getTodayJobCount(userId);
  if (used >= entitlement.dailyJobLimit) {
    throw AppError.quotaExceeded(
      `Daily limit reached (${used}/${entitlement.dailyJobLimit} jobs on ${entitlement.planName} plan). Upgrade or try again tomorrow (UTC).`
    );
  }
  return entitlement;
}

export async function incrementJobUsage(userId: string): Promise<void> {
  const usageDate = todayUtcDate();
  await prisma.usageRecord.upsert({
    where: { userId_usageDate: { userId, usageDate } },
    update: { jobsCount: { increment: 1 } },
    create: { userId, usageDate, jobsCount: 1 }
  });
}

export async function assertStorageQuotaAvailable(userId: string, incomingBytes: number) {
  const entitlement = await resolveUserEntitlement(userId);
  const maxSingle = entitlement.maxUploadSizeMb * 1024 * 1024;
  if (incomingBytes > maxSingle) {
    throw AppError.badRequest(
      `File exceeds your ${entitlement.planName} plan maximum single-file limit of ${entitlement.maxUploadSizeMb} MB.`
    );
  }
  const used = await getUserStorageBytes(userId);
  const quotaBytes = BigInt(entitlement.storageQuotaMb) * BigInt(1024 * 1024);
  if (used + BigInt(incomingBytes) > quotaBytes) {
    throw AppError.quotaExceeded(
      `Insufficient temporary storage quota (${entitlement.storageQuotaMb} MB limit on ${entitlement.planName} plan). Delete unused files to free space.`
    );
  }
  return entitlement;
}

export async function recordExternalApiUsage(params: {
  userId?: string;
  provider: string;
  endpoint: string;
  statusCode: number;
  latencyMs: number;
  quotaUnits?: number;
}): Promise<void> {
  await prisma.apiUsage.create({
    data: {
      userId: params.userId ?? null,
      provider: params.provider,
      endpoint: params.endpoint,
      statusCode: params.statusCode,
      latencyMs: params.latencyMs,
      quotaUnits: params.quotaUnits ?? 1
    }
  });
}
