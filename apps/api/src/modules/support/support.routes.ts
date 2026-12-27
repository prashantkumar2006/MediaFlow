import type { FastifyInstance } from "fastify";
import { supportTicketSchema } from "@mediaflow/validation";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../lib/errors.js";

export async function supportRoutes(fastify: FastifyInstance) {
  fastify.post(
    "/tickets",
    {
      preHandler: [fastify.optionalAuth],
      config: { rateLimit: { max: 8, timeWindow: "15 minutes" } }
    },
    async (req, reply) => {
      const data = supportTicketSchema.parse(req.body);
      const email = req.auth?.email ?? data.contactEmail;
      if (!email) {
        throw AppError.badRequest("Contact email is required for support submissions.");
      }
      const ticket = await prisma.supportTicket.create({
        data: {
          userId: req.auth?.userId ?? null,
          contactEmail: email,
          subject: data.subject,
          category: data.category,
          message: data.message
        }
      });
      return reply.status(201).send({
        ticket: {
          id: ticket.id,
          subject: ticket.subject,
          category: ticket.category,
          status: ticket.status,
          createdAt: ticket.createdAt.toISOString()
        }
      });
    }
  );

  fastify.get("/tickets/mine", { preHandler: [fastify.authenticate] }, async (req) => {
    const items = await prisma.supportTicket.findMany({
      where: { userId: req.auth!.userId },
      orderBy: { createdAt: "desc" },
      take: 50
    });
    return {
      items: items.map((t) => ({
        id: t.id,
        subject: t.subject,
        category: t.category,
        status: t.status,
        adminReply: t.adminReply,
        createdAt: t.createdAt.toISOString(),
        resolvedAt: t.resolvedAt?.toISOString() ?? null
      }))
    };
  });
}
