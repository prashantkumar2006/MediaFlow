import { Queue, Worker } from "bullmq";
import { Redis } from "ioredis";
import { PrismaClient } from "@prisma/client";
import pino from "pino";
import { QUEUE_NAMES } from "@mediaflow/shared";
import { createWorkerS3, processMediaJob } from "./processor.js";
import { cleanupExpiredMedia } from "./cleanup.js";

const logger = pino({ level: process.env.LOG_LEVEL || "info" });
const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
const concurrency = Number(process.env.WORKER_CONCURRENCY || 2);

const prisma = new PrismaClient();
const s3 = createWorkerS3();
const connection = new Redis(redisUrl, { maxRetriesPerRequest: null });
const pubRedis = new Redis(redisUrl, { maxRetriesPerRequest: null });
const dlq = new Queue(QUEUE_NAMES.DEAD_LETTER, { connection });
const cleanupQueue = new Queue(QUEUE_NAMES.CLEANUP, { connection });

async function start() {
  // Schedule recurring expired-file cleanup every 30 minutes
  await cleanupQueue.add(
    "cleanup-expired",
    {},
    {
      repeat: { every: 30 * 60 * 1000 },
      jobId: "mediaflow-recurring-cleanup"
    }
  );

  const mediaWorker = new Worker<{ jobId: string }>(
    QUEUE_NAMES.MEDIA_PROCESSING,
    async (job) => {
      logger.info({ jobId: job.data.jobId, attempt: job.attemptsMade + 1 }, "Starting media job");
      await processMediaJob({ prisma, redis: pubRedis, s3, jobId: job.data.jobId });
    },
    {
      connection,
      concurrency,
      lockDuration: 120000
    }
  );

  const cleanupWorker = new Worker(
    QUEUE_NAMES.CLEANUP,
    async () => {
      const result = await cleanupExpiredMedia(prisma, s3);
      logger.info(result, "Expired media cleanup finished");
    },
    { connection, concurrency: 1 }
  );

  mediaWorker.on("failed", async (job, err) => {
    logger.error({ jobId: job?.id, err: err.message }, "Media job failed");
    if (job && job.attemptsMade >= (job.opts.attempts ?? 3)) {
      await dlq.add("dead-letter-job", {
        originalJobId: job.data.jobId,
        error: err.message,
        failedAt: new Date().toISOString()
      });
    }
  });

  // Periodic health heartbeat in Redis
  const heartbeat = setInterval(() => {
    void pubRedis.set("mediaflow:worker:heartbeat", new Date().toISOString(), "EX", 60);
  }, 15000);
  await pubRedis.set("mediaflow:worker:heartbeat", new Date().toISOString(), "EX", 60);

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Shutting down MediaFlow worker...");
    clearInterval(heartbeat);
    await Promise.allSettled([mediaWorker.close(), cleanupWorker.close(), dlq.close(), cleanupQueue.close()]);
    await Promise.allSettled([connection.quit(), pubRedis.quit(), prisma.$disconnect()]);
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  logger.info({ concurrency }, "MediaFlow worker started and listening for BullMQ jobs");
}

start().catch((err) => {
  logger.error({ err }, "Worker startup failed");
  process.exit(1);
});
