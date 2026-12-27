import type { FastifyInstance } from "fastify";
import { prisma } from "../../lib/prisma.js";

export async function notificationsRoutes(fastify: FastifyInstance) {
  fastify.get("/", { preHandler: [fastify.authenticate] }, async (req) => {
    const [items, unreadCount, announcements] = await Promise.all([
      prisma.notification.findMany({
        where: { userId: req.auth!.userId },
        orderBy: { createdAt: "desc" },
        take: 40
      }),
      prisma.notification.count({
        where: { userId: req.auth!.userId, readAt: null }
      }),
      prisma.systemAnnouncement.findMany({
        where: { active: true },
        orderBy: { createdAt: "desc" },
        take: 5
      })
    ]);
    return {
      items: items.map((n) => ({ ...n, createdAt: n.createdAt.toISOString() })),
      unreadCount,
      announcements
    };
  });

  fastify.post("/:id/read", { preHandler: [fastify.authenticate] }, async (req) => {
    const { id } = req.params as { id: string };
    await prisma.notification.updateMany({
      where: { id, userId: req.auth!.userId },
      data: { readAt: new Date() }
    });
    return { ok: true };
  });

  fastify.get("/announcements", async () => {
    const items = await prisma.systemAnnouncement.findMany({
      where: { active: true },
      orderBy: { createdAt: "desc" },
      take: 5
    });
    return { items };
  });
}
