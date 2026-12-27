import type { FastifyInstance } from "fastify";
import { paginationQuerySchema } from "@mediaflow/validation";
import { prisma } from "../../lib/prisma.js";

export async function downloadsRoutes(fastify: FastifyInstance) {
  fastify.get("/", { preHandler: [fastify.authenticate] }, async (req) => {
    const { page, pageSize } = paginationQuerySchema.parse(req.query);
    const where = { userId: req.auth!.userId };
    const [total, items] = await Promise.all([
      prisma.download.count({ where }),
      prisma.download.findMany({
        where,
        include: {
          mediaFile: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true, deletedAt: true } },
          job: { select: { id: true, toolCategory: true, sourceType: true, platform: { select: { name: true } } } }
        },
        orderBy: { downloadedAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize
      })
    ]);

    return {
      items: items.map((d) => ({
        id: d.id,
        jobId: d.jobId,
        fileName: d.mediaFile.originalName,
        mimeType: d.mediaFile.mimeType,
        sizeBytes: Number(d.mediaFile.sizeBytes),
        expired: Boolean(d.mediaFile.deletedAt),
        toolCategory: d.job.toolCategory,
        platformName: d.job.platform.name,
        downloadedAt: d.downloadedAt.toISOString()
      })),
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize))
    };
  });
}
