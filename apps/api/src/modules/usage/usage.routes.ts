import type { FastifyInstance } from "fastify";
import { prisma } from "../../lib/prisma.js";
import { resolveUserEntitlement } from "../subscriptions/entitlement.service.js";
import { getTodayJobCount, getUserStorageBytes } from "./usage.service.js";

export async function usageRoutes(fastify: FastifyInstance) {
  fastify.get("/summary", { preHandler: [fastify.authenticate] }, async (req) => {
    const userId = req.auth!.userId;
    const since = new Date(Date.now() - 30 * 86400 * 1000);
    const [entitlement, todayJobs, storageBytes, totalJobs, recentRecords] = await Promise.all([
      resolveUserEntitlement(userId),
      getTodayJobCount(userId),
      getUserStorageBytes(userId),
      prisma.mediaJob.count({ where: { userId, deletedAt: null } }),
      prisma.usageRecord.findMany({
        where: { userId, usageDate: { gte: since } },
        orderBy: { usageDate: "asc" }
      })
    ]);

    return {
      plan: entitlement,
      todayJobsUsed: todayJobs,
      todayJobsRemaining: Math.max(0, entitlement.dailyJobLimit - todayJobs),
      storageUsedBytes: Number(storageBytes),
      storageQuotaBytes: entitlement.storageQuotaMb * 1024 * 1024,
      totalJobsAllTime: totalJobs,
      history: recentRecords.map((r) => ({
        date: r.usageDate.toISOString().slice(0, 10),
        jobsCount: r.jobsCount,
        apiCalls: r.apiCalls
      }))
    };
  });
}
