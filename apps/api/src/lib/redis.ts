import { Redis } from "ioredis";
import { Queue } from "bullmq";
import { QUEUE_NAMES } from "@mediaflow/shared";
import { getEnv } from "../config/env.js";
import { AppError } from "./errors.js";

let redisClient: Redis | null = null;
let processingQueue: Queue | null = null;
let cleanupQueue: Queue | null = null;

export function isRedisConfigured(): boolean {
  return Boolean(getEnv().REDIS_URL);
}

function requireRedisUrl(): string {
  const url = getEnv().REDIS_URL;
  if (!url) {
    throw AppError.unavailable(
      "Background processing queue (Redis + Worker) is not connected on this free deployment yet. Set REDIS_URL and start @mediaflow/worker to enable FFmpeg jobs and live SSE progress."
    );
  }
  return url;
}

export function getRedis(): Redis {
  if (!redisClient) {
    redisClient = new Redis(requireRedisUrl(), {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      lazyConnect: false
    });
  }
  return redisClient;
}

export function createRedisSubscriber(): Redis {
  return new Redis(requireRedisUrl(), {
    maxRetriesPerRequest: null
  });
}

export function getProcessingQueue(): Queue {
  if (!processingQueue) {
    const env = getEnv();
    processingQueue = new Queue(QUEUE_NAMES.MEDIA_PROCESSING, {
      connection: getRedis(),
      defaultJobOptions: {
        attempts: env.JOB_MAX_ATTEMPTS,
        backoff: {
          type: "exponential",
          delay: 3000
        },
        removeOnComplete: { age: 86400, count: 1000 },
        removeOnFail: { age: 7 * 86400, count: 2000 }
      }
    });
  }
  return processingQueue;
}

export function getCleanupQueue(): Queue {
  if (!cleanupQueue) {
    cleanupQueue = new Queue(QUEUE_NAMES.CLEANUP, {
      connection: getRedis(),
      defaultJobOptions: {
        removeOnComplete: 100,
        removeOnFail: 200
      }
    });
  }
  return cleanupQueue;
}

export async function closeRedisResources(): Promise<void> {
  await Promise.allSettled([
    processingQueue?.close(),
    cleanupQueue?.close(),
    redisClient?.quit()
  ]);
  processingQueue = null;
  cleanupQueue = null;
  redisClient = null;
}
