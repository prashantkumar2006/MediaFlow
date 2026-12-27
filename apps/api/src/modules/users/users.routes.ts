import type { FastifyInstance } from "fastify";
import { updateProfileSchema } from "@mediaflow/validation";
import { prisma } from "../../lib/prisma.js";
import { getEnv } from "../../config/env.js";
import { AppError } from "../../lib/errors.js";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "../../plugins/auth.js";

export async function usersRoutes(fastify: FastifyInstance) {
  fastify.patch("/profile", { preHandler: [fastify.authenticate] }, async (req) => {
    const data = updateProfileSchema.parse(req.body);
    const profile = await prisma.userProfile.upsert({
      where: { userId: req.auth!.userId },
      update: data,
      create: {
        userId: req.auth!.userId,
        fullName: data.fullName ?? req.auth!.email.split("@")[0],
        ...data
      }
    });
    return { profile };
  });

  // DPDP Act Data Export endpoint
  fastify.get("/export", { preHandler: [fastify.authenticate] }, async (req) => {
    const userId = req.auth!.userId;
    const [user, jobs, tickets, payments, usage] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          emailVerifiedAt: true,
          consentDataProcessing: true,
          consentAcceptedAt: true,
          createdAt: true,
          profile: true
        }
      }),
      prisma.mediaJob.findMany({
        where: { userId },
        select: {
          id: true,
          toolCategory: true,
          sourceType: true,
          status: true,
          createdAt: true,
          completedAt: true
        },
        orderBy: { createdAt: "desc" },
        take: 200
      }),
      prisma.supportTicket.findMany({
        where: { userId },
        select: { id: true, subject: true, category: true, status: true, createdAt: true }
      }),
      prisma.paymentTransaction.findMany({
        where: { userId },
        select: { id: true, provider: true, amountPaise: true, currency: true, status: true, createdAt: true }
      }),
      prisma.usageRecord.findMany({
        where: { userId },
        select: { usageDate: true, jobsCount: true, apiCalls: true }
      })
    ]);
    if (!user) throw AppError.notFound("Account not found.");
    return {
      exportedAt: new Date().toISOString(),
      account: user,
      jobs,
      tickets,
      payments,
      usage
    };
  });

  // Account soft-delete + revoke sessions + expire files
  fastify.delete("/account", { preHandler: [fastify.authenticate] }, async (req, reply) => {
    const userId = req.auth!.userId;
    const now = new Date();
    const anonymizedEmail = `deleted+${userId}@deleted.mediaflow.invalid`;
    await prisma.$transaction([
      prisma.userSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now }
      }),
      prisma.mediaFile.updateMany({
        where: { userId, deletedAt: null },
        data: { expiresAt: now }
      }),
      prisma.user.update({
        where: { id: userId },
        data: {
          email: anonymizedEmail,
          passwordHash: null,
          googleId: null,
          deletedAt: now,
          isSuspended: true
        }
      }),
      prisma.auditLog.create({
        data: {
          actorId: userId,
          action: "ACCOUNT_DELETED",
          resource: "users",
          resourceId: userId,
          ipAddress: req.ip
        }
      })
    ]);
    const env = getEnv();
    const secure = env.COOKIE_SECURE ?? env.NODE_ENV === "production";
    const clearOpts = {
      httpOnly: true,
      secure,
      sameSite: (secure ? "none" : "lax") as "none" | "lax",
      path: "/",
      domain: env.COOKIE_DOMAIN && env.COOKIE_DOMAIN !== "localhost" ? env.COOKIE_DOMAIN : undefined
    };
    reply.clearCookie(ACCESS_COOKIE, clearOpts);
    reply.clearCookie(REFRESH_COOKIE, clearOpts);
    return {
      deleted: true,
      message: "Your account has been deactivated and scheduled for permanent file cleanup."
    };
  });
}
