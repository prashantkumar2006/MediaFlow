import type { FastifyInstance } from "fastify";
import {
  adminAnnouncementSchema,
  adminUpdatePlanSchema,
  adminUpdateUserSchema,
  paginationQuerySchema
} from "@mediaflow/validation";
import { prisma } from "../../lib/prisma.js";
import { getProcessingQueue, isRedisConfigured } from "../../lib/redis.js";
import { AppError } from "../../lib/errors.js";
import { getLivePlatformIntegrationStatus, getLiveSttStatus } from "../platforms/providers.js";
import type { PlatformSlug } from "@mediaflow/types";

export async function adminRoutes(fastify: FastifyInstance) {
  const adminGuard = fastify.requireRole(["ADMIN", "SUPER_ADMIN"]);

  fastify.get("/overview", { preHandler: [adminGuard] }, async () => {
    const since24h = new Date(Date.now() - 86400 * 1000);
    const since30d = new Date(Date.now() - 30 * 86400 * 1000);
    const [
      totalUsers,
      newUsers30d,
      activeUsers24h,
      totalJobs,
      completedJobs,
      failedJobs,
      storageAgg,
      revenueAgg,
      activeSubs,
      openTickets,
      apiCalls24h,
      queueCounts
    ] = await Promise.all([
      prisma.user.count({ where: { deletedAt: null } }),
      prisma.user.count({ where: { deletedAt: null, createdAt: { gte: since30d } } }),
      prisma.userSession.count({ where: { revokedAt: null, expiresAt: { gt: new Date() } } }),
      prisma.mediaJob.count(),
      prisma.mediaJob.count({ where: { status: "COMPLETED" } }),
      prisma.mediaJob.count({ where: { status: "FAILED" } }),
      prisma.mediaFile.aggregate({ where: { deletedAt: null }, _sum: { sizeBytes: true } }),
      prisma.paymentTransaction.aggregate({
        where: { status: "SUCCEEDED" },
        _sum: { amountPaise: true }
      }),
      prisma.subscription.count({ where: { status: { in: ["ACTIVE", "TRIALING"] } } }),
      prisma.supportTicket.count({ where: { status: { in: ["OPEN", "IN_PROGRESS"] } } }),
      prisma.apiUsage.count({ where: { createdAt: { gte: since24h } } }),
      isRedisConfigured()
        ? getProcessingQueue()
            .getJobCounts("waiting", "active", "completed", "failed", "delayed")
            .catch(() => null)
        : Promise.resolve(null)
    ]);

    return {
      metrics: {
        totalUsers,
        newUsers30d,
        activeSessions: activeUsers24h,
        totalJobs,
        completedJobs,
        failedJobs,
        storageBytes: Number(storageAgg._sum.sizeBytes ?? BigInt(0)),
        totalRevenueInr: Math.round((revenueAgg._sum.amountPaise ?? 0) / 100),
        activeSubscriptions: activeSubs,
        openTickets,
        apiCalls24h
      },
      queue: queueCounts ?? { unavailable: true },
      sttStatus: getLiveSttStatus(),
      checkedAt: new Date().toISOString()
    };
  });

  fastify.get("/users", { preHandler: [adminGuard] }, async (req) => {
    const { page, pageSize } = paginationQuerySchema.parse(req.query);
    const [total, users] = await Promise.all([
      prisma.user.count(),
      prisma.user.findMany({
        include: { role: true, profile: true, _count: { select: { mediaJobs: true } } },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize
      })
    ]);
    return {
      items: users.map((u) => ({
        id: u.id,
        email: u.email,
        fullName: u.profile?.fullName ?? u.email,
        role: u.role.name,
        isSuspended: u.isSuspended,
        emailVerified: Boolean(u.emailVerifiedAt),
        jobsCount: u._count.mediaJobs,
        createdAt: u.createdAt.toISOString(),
        lastLoginAt: u.lastLoginAt?.toISOString() ?? null
      })),
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize))
    };
  });

  fastify.patch("/users/:id", { preHandler: [adminGuard] }, async (req) => {
    const { id } = req.params as { id: string };
    const data = adminUpdateUserSchema.parse(req.body);
    let roleId: string | undefined;
    if (data.role) {
      const role = await prisma.role.findUnique({ where: { name: data.role } });
      if (!role) throw AppError.badRequest("Invalid role.");
      roleId = role.id;
    }
    const updated = await prisma.user.update({
      where: { id },
      data: {
        roleId,
        isSuspended: data.isSuspended,
        suspensionReason: data.suspensionReason
      },
      include: { role: true }
    });
    if (data.isSuspended) {
      await prisma.userSession.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date() }
      });
    }
    await prisma.auditLog.create({
      data: {
        actorId: req.auth!.userId,
        action: "ADMIN_UPDATE_USER",
        resource: "users",
        resourceId: id,
        metadata: data
      }
    });
    return {
      user: {
        id: updated.id,
        email: updated.email,
        role: updated.role.name,
        isSuspended: updated.isSuspended
      }
    };
  });

  fastify.get("/platforms", { preHandler: [adminGuard] }, async () => {
    const rows = await prisma.platform.findMany({ orderBy: { name: "asc" } });
    return {
      items: rows.map((p) => ({
        ...p,
        liveIntegrationStatus: getLivePlatformIntegrationStatus(p.slug as PlatformSlug)
      }))
    };
  });

  fastify.patch("/platforms/:id", { preHandler: [adminGuard] }, async (req) => {
    const { id } = req.params as { id: string };
    const body = req.body as { isEnabled?: boolean };
    const updated = await prisma.platform.update({
      where: { id },
      data: { isEnabled: Boolean(body.isEnabled), lastCheckedAt: new Date() }
    });
    return { platform: updated };
  });

  fastify.get("/plans", { preHandler: [adminGuard] }, async () => {
    const items = await prisma.subscriptionPlan.findMany({ orderBy: { priceInrMonthly: "asc" } });
    return { items };
  });

  fastify.patch("/plans/:id", { preHandler: [adminGuard] }, async (req) => {
    const { id } = req.params as { id: string };
    const data = adminUpdatePlanSchema.parse(req.body);
    const updated = await prisma.subscriptionPlan.update({ where: { id }, data });
    await prisma.auditLog.create({
      data: {
        actorId: req.auth!.userId,
        action: "ADMIN_UPDATE_PLAN",
        resource: "subscription_plans",
        resourceId: id,
        metadata: data
      }
    });
    return { plan: updated };
  });

  fastify.get("/jobs", { preHandler: [adminGuard] }, async (req) => {
    const { page, pageSize } = paginationQuerySchema.parse(req.query);
    const [total, items] = await Promise.all([
      prisma.mediaJob.count(),
      prisma.mediaJob.findMany({
        include: {
          platform: { select: { name: true, slug: true } },
          user: { select: { email: true } }
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize
      })
    ]);
    return {
      items: items.map((j) => ({
        id: j.id,
        userEmail: j.user.email,
        platform: j.platform.name,
        toolCategory: j.toolCategory,
        sourceType: j.sourceType,
        status: j.status,
        progress: j.progress,
        stage: j.stage,
        errorCode: j.errorCode,
        errorMessage: j.errorMessage,
        createdAt: j.createdAt.toISOString()
      })),
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize))
    };
  });

  fastify.get("/tickets", { preHandler: [fastify.requireRole(["SUPPORT", "ADMIN", "SUPER_ADMIN"])] }, async () => {
    const items = await prisma.supportTicket.findMany({
      orderBy: { createdAt: "desc" },
      take: 100
    });
    return { items };
  });

  fastify.patch("/tickets/:id", { preHandler: [fastify.requireRole(["SUPPORT", "ADMIN", "SUPER_ADMIN"])] }, async (req) => {
    const { id } = req.params as { id: string };
    const body = req.body as { status?: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED"; adminReply?: string };
    const updated = await prisma.supportTicket.update({
      where: { id },
      data: {
        status: body.status,
        adminReply: body.adminReply,
        resolvedAt: body.status === "RESOLVED" || body.status === "CLOSED" ? new Date() : undefined
      }
    });
    return { ticket: updated };
  });

  fastify.get("/audit-logs", { preHandler: [adminGuard] }, async () => {
    const items = await prisma.auditLog.findMany({
      include: { actor: { select: { email: true } } },
      orderBy: { createdAt: "desc" },
      take: 100
    });
    return { items };
  });

  fastify.post("/announcements", { preHandler: [adminGuard] }, async (req, reply) => {
    const data = adminAnnouncementSchema.parse(req.body);
    const created = await prisma.systemAnnouncement.create({ data });
    return reply.status(201).send({ announcement: created });
  });
}
