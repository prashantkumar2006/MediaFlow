import type { FastifyInstance } from "fastify";
import { createJobSchema, paginationQuerySchema } from "@mediaflow/validation";
import { REDIS_CHANNELS } from "@mediaflow/shared";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../lib/errors.js";
import { createRedisSubscriber, getProcessingQueue, isRedisConfigured } from "../../lib/redis.js";
import { assertJobQuotaAvailable, incrementJobUsage } from "../usage/usage.service.js";
import {
  createPresignedDownloadUrl
} from "../storage/storage.service.js";
import { getLiveSttStatus } from "../platforms/providers.js";

function serializeJob(job: {
  id: string;
  toolCategory: string;
  sourceType: string;
  sourceUrl: string | null;
  selectedOptionId: string;
  language: string | null;
  status: string;
  progress: number | null;
  stage: string;
  errorCode: string | null;
  errorMessage: string | null;
  resultText: string | null;
  createdAt: Date;
  startedAt: Date | null;
  completedAt: Date | null;
  cancelledAt: Date | null;
  expiresAt: Date | null;
  platform?: { slug: string; name: string };
  outputFile?: { id: string; originalName: string; mimeType: string; sizeBytes: bigint } | null;
  metadata?: {
    title: string | null;
    author: string | null;
    durationSeconds: number | null;
    thumbnailUrl: string | null;
    width: number | null;
    height: number | null;
  } | null;
}) {
  return {
    id: job.id,
    platform: job.platform?.slug ?? null,
    platformName: job.platform?.name ?? null,
    toolCategory: job.toolCategory,
    sourceType: job.sourceType,
    sourceUrl: job.sourceUrl,
    selectedOptionId: job.selectedOptionId,
    language: job.language,
    status: job.status,
    progress: job.progress,
    stage: job.stage,
    errorCode: job.errorCode,
    errorMessage: job.errorMessage,
    resultText: job.resultText,
    outputFile: job.outputFile
      ? {
          id: job.outputFile.id,
          originalName: job.outputFile.originalName,
          mimeType: job.outputFile.mimeType,
          sizeBytes: Number(job.outputFile.sizeBytes)
        }
      : null,
    metadata: job.metadata ?? null,
    createdAt: job.createdAt.toISOString(),
    startedAt: job.startedAt?.toISOString() ?? null,
    completedAt: job.completedAt?.toISOString() ?? null,
    cancelledAt: job.cancelledAt?.toISOString() ?? null,
    expiresAt: job.expiresAt?.toISOString() ?? null
  };
}

export async function processingRoutes(fastify: FastifyInstance) {
  fastify.post(
    "/jobs",
    {
      preHandler: [fastify.authenticate],
      config: { rateLimit: { max: 20, timeWindow: "1 minute" } }
    },
    async (req, reply) => {
      const data = createJobSchema.parse(req.body);
      const userId = req.auth!.userId;

      if (!isRedisConfigured()) {
        throw AppError.unavailable(
          "Background processing worker (Redis) is not connected on this deployment yet. Configure REDIS_URL and deploy @mediaflow/worker to process jobs."
        );
      }

      if (data.toolCategory === "TRANSCRIPTION" && getLiveSttStatus() !== "CONNECTED") {
        throw AppError.unavailable(
          "Transcription is currently unavailable because no STT_PROVIDER API key is configured."
        );
      }

      const entitlement = await assertJobQuotaAvailable(userId);
      const platform = await prisma.platform.findUnique({ where: { slug: data.platform } });
      if (!platform || !platform.isEnabled) {
        throw AppError.unavailable("Selected platform is currently disabled or unavailable.");
      }

      if (data.sourceType === "UPLOAD") {
        const file = await prisma.mediaFile.findUnique({ where: { id: data.mediaFileId } });
        if (!file || file.deletedAt || file.userId !== userId || !file.isUploaded) {
          throw AppError.badRequest("Valid confirmed uploaded file is required.");
        }
      }

      const expiresAt = new Date(Date.now() + entitlement.retentionHours * 3600 * 1000);
      const job = await prisma.mediaJob.create({
        data: {
          userId,
          platformId: platform.id,
          inputFileId: data.sourceType === "UPLOAD" ? data.mediaFileId : null,
          toolCategory: data.toolCategory,
          sourceType: data.sourceType,
          sourceUrl: data.sourceType === "URL" ? data.sourceUrl : null,
          selectedOptionId: data.selectedOptionId,
          language: data.language,
          status: "WAITING",
          progress: null,
          stage: "Queued for worker",
          priority: entitlement.queuePriority,
          rightsAttestedAt: new Date(),
          expiresAt,
          history: {
            create: {
              status: "WAITING",
              stage: "Queued for worker",
              message: "Job created and submitted to processing queue."
            }
          }
        },
        include: { platform: true }
      });

      const queue = getProcessingQueue();
      const bullJob = await queue.add(
        "process-media",
        { jobId: job.id },
        {
          jobId: job.id,
          priority: entitlement.queuePriority
        }
      );

      await Promise.all([
        prisma.mediaJob.update({
          where: { id: job.id },
          data: { bullJobId: String(bullJob.id) }
        }),
        incrementJobUsage(userId)
      ]);

      return reply.status(202).send({ job: serializeJob(job) });
    }
  );

  fastify.get("/jobs", { preHandler: [fastify.authenticate] }, async (req) => {
    const { page, pageSize } = paginationQuerySchema.parse(req.query);
    const skip = (page - 1) * pageSize;
    const where = { userId: req.auth!.userId, deletedAt: null };
    const [total, items] = await Promise.all([
      prisma.mediaJob.count({ where }),
      prisma.mediaJob.findMany({
        where,
        include: { platform: true, outputFile: true, metadata: true },
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize
      })
    ]);
    return {
      items: items.map(serializeJob),
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize))
    };
  });

  fastify.get("/jobs/:id", { preHandler: [fastify.authenticate] }, async (req) => {
    const { id } = req.params as { id: string };
    const job = await prisma.mediaJob.findUnique({
      where: { id },
      include: {
        platform: true,
        outputFile: true,
        metadata: true,
        history: { orderBy: { createdAt: "asc" } }
      }
    });
    if (!job || job.deletedAt || job.userId !== req.auth!.userId) {
      throw AppError.notFound("Job not found.");
    }
    return {
      job: serializeJob(job),
      history: job.history
    };
  });

  fastify.post("/jobs/:id/cancel", { preHandler: [fastify.authenticate] }, async (req) => {
    const { id } = req.params as { id: string };
    const job = await prisma.mediaJob.findUnique({ where: { id } });
    if (!job || job.deletedAt || job.userId !== req.auth!.userId) {
      throw AppError.notFound("Job not found.");
    }
    if (["COMPLETED", "FAILED", "CANCELLED"].includes(job.status)) {
      throw AppError.badRequest(`Job is already ${job.status.toLowerCase()}.`);
    }

    if (isRedisConfigured()) {
      const queue = getProcessingQueue();
      const bullJob = await queue.getJob(job.id).catch(() => null);
      if (bullJob) {
        const state = await bullJob.getState().catch(() => "");
        if (state === "waiting" || state === "delayed") {
          await bullJob.remove().catch(() => undefined);
        }
      }
    }

    const updated = await prisma.mediaJob.update({
      where: { id: job.id },
      data: {
        status: "CANCELLED",
        stage: "Cancelled by user",
        cancelledAt: new Date(),
        history: {
          create: {
            status: "CANCELLED",
            stage: "Cancelled by user",
            message: "Cancellation requested by owner."
          }
        }
      },
      include: { platform: true }
    });
    return { job: serializeJob(updated) };
  });

  // Real-time Server-Sent Events (SSE) progress endpoint backed by Redis Pub/Sub
  fastify.get("/jobs/:id/events", { preHandler: [fastify.authenticate] }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const job = await prisma.mediaJob.findUnique({
      where: { id },
      select: { id: true, userId: true, status: true, progress: true, stage: true, errorCode: true, updatedAt: true }
    });
    if (!job || job.userId !== req.auth!.userId) {
      throw AppError.notFound("Job not found.");
    }

    reply.raw.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    });

    const sendEvent = (payload: unknown) => {
      reply.raw.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    sendEvent({
      jobId: job.id,
      status: job.status,
      progress: job.progress,
      stage: job.stage,
      errorCode: job.errorCode,
      updatedAt: job.updatedAt.toISOString()
    });

    if (["COMPLETED", "FAILED", "CANCELLED"].includes(job.status)) {
      reply.raw.end();
      return reply;
    }

    const sub = createRedisSubscriber();
    await sub.subscribe(REDIS_CHANNELS.JOB_PROGRESS);

    const heartbeat = setInterval(() => {
      reply.raw.write(`: heartbeat\n\n`);
    }, 15000);

    const cleanup = () => {
      clearInterval(heartbeat);
      sub.unsubscribe(REDIS_CHANNELS.JOB_PROGRESS).catch(() => undefined);
      sub.quit().catch(() => undefined);
    };

    sub.on("message", (_channel, message) => {
      try {
        const parsed = JSON.parse(message) as { jobId: string; status: string };
        if (parsed.jobId === id) {
          sendEvent(parsed);
          if (["COMPLETED", "FAILED", "CANCELLED"].includes(parsed.status)) {
            cleanup();
            reply.raw.end();
          }
        }
      } catch {
        // Ignore malformed messages
      }
    });

    req.raw.on("close", cleanup);
    return reply;
  });

  fastify.post("/jobs/:id/download", { preHandler: [fastify.authenticate] }, async (req) => {
    const { id } = req.params as { id: string };
    const job = await prisma.mediaJob.findUnique({
      where: { id },
      include: { outputFile: true }
    });
    if (!job || job.deletedAt || job.userId !== req.auth!.userId) {
      throw AppError.notFound("Job not found.");
    }
    if (job.status !== "COMPLETED" || !job.outputFile || job.outputFile.deletedAt) {
      throw AppError.badRequest("No downloadable output file is available for this job.");
    }

    const signed = await createPresignedDownloadUrl({
      bucket: job.outputFile.bucket,
      objectKey: job.outputFile.objectKey,
      downloadFileName: job.outputFile.originalName
    });

    await prisma.download.create({
      data: {
        userId: req.auth!.userId,
        jobId: job.id,
        mediaFileId: job.outputFile.id,
        ipAddress: req.ip,
        userAgent: req.headers["user-agent"]?.slice(0, 200)
      }
    });

    return {
      downloadUrl: signed.downloadUrl,
      expiresInSeconds: signed.expiresInSeconds,
      fileName: job.outputFile.originalName,
      mimeType: job.outputFile.mimeType,
      sizeBytes: Number(job.outputFile.sizeBytes)
    };
  });
}
