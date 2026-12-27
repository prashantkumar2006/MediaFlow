import { Redis } from "ioredis";
import { Queue } from "bullmq";
import { QUEUE_NAMES } from "@mediaflow/shared";
import { getEnv } from "../config/env.js";

let redisClient: Redis | null = null;
let processingQueue: Queue | null = null;
let cleanupQueue: Queue | null = null;

export function getRedis(): Redis {
  if (!redisClient) {
    const env = getEnv();
    redisClient = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      lazyConnect: false
    });
  }
  return redisClient;
}

export function createRedisSubscriber(): Redis {
  const env = getEnv();
  return new Redis(env.REDIS_URL, {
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
