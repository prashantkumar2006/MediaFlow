import Fastify from "fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { ZodError } from "zod";
import { ERROR_CODES } from "@mediaflow/shared";
import { getEnv } from "./config/env.js";
import { AppError } from "./lib/errors.js";
import { prisma } from "./lib/prisma.js";
import { getRedis, isRedisConfigured } from "./lib/redis.js";
import { authPlugin } from "./plugins/auth.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { usersRoutes } from "./modules/users/users.routes.js";
import { platformsRoutes } from "./modules/platforms/platforms.routes.js";
import { mediaRoutes } from "./modules/media/media.routes.js";
import { storageRoutes } from "./modules/storage/storage.routes.js";
import { processingRoutes } from "./modules/processing/processing.routes.js";
import { downloadsRoutes } from "./modules/downloads/downloads.routes.js";
import { subscriptionsRoutes } from "./modules/subscriptions/subscriptions.routes.js";
import { paymentsRoutes } from "./modules/payments/payments.routes.js";
import { usageRoutes } from "./modules/usage/usage.routes.js";
import { notificationsRoutes } from "./modules/notifications/notifications.routes.js";
import { supportRoutes } from "./modules/support/support.routes.js";
import { adminRoutes } from "./modules/admin/admin.routes.js";

export async function buildApp() {
  const env = getEnv();
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      redact: {
        paths: ["req.headers.authorization", "req.headers.cookie", "*.password", "*.passwordHash"],
        censor: "[REDACTED]"
      }
    },
    trustProxy: true,
    bodyLimit: 1024 * 1024 // 1 MB JSON body limit (media uploads go directly to object storage via presigned URL)
  });

  const allowedOrigins = env.CORS_ALLOWED_ORIGINS.split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  await app.register(helmet, {
    contentSecurityPolicy: false, // API responds with JSON; CSP is enforced on web app
    crossOriginResourcePolicy: { policy: "cross-origin" }
  });

  await app.register(cors, {
    origin: (origin, cb) => {
      if (!origin) return cb(null, true);
      if (allowedOrigins.includes(origin)) return cb(null, true);
      return cb(new Error("Origin not permitted by CORS"), false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"]
  });

  await app.register(cookie, {
    secret: env.COOKIE_SECRET
  });

  await app.register(rateLimit, {
    max: 120,
    timeWindow: "1 minute",
    keyGenerator: (req) => req.ip
  });

  await app.register(authPlugin);

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ZodError) {
      return reply.status(400).send({
        error: {
          code: ERROR_CODES.VALIDATION_ERROR,
          message: err.issues[0]?.message ?? "Invalid request payload.",
          details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
          requestId: req.id
        }
      });
    }
    if (err instanceof AppError) {
      return reply.status(err.statusCode).send({
        error: {
          code: err.code,
          message: err.message,
          details: err.details,
          requestId: req.id
        }
      });
    }
    req.log.error({ err, requestId: req.id }, "Unhandled API error");
    const status = (err as { statusCode?: number }).statusCode ?? 500;
    return reply.status(status).send({
      error: {
        code: status === 429 ? ERROR_CODES.RATE_LIMITED : ERROR_CODES.INTERNAL_ERROR,
        message: status === 429 ? "Too many requests. Please slow down." : "An unexpected error occurred.",
        requestId: req.id
      }
    });
  });

  app.get("/health", async () => ({
    status: "ok",
    service: "mediaflow-api",
    env: env.APP_ENV,
    timestamp: new Date().toISOString()
  }));

  app.get("/ready", async (_req, reply) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      let redisStatus: "ok" | "not_configured" = "not_configured";
      if (isRedisConfigured()) {
        await getRedis().ping();
        redisStatus = "ok";
      }
      return { status: "ready", db: "ok", redis: redisStatus };
    } catch (err) {
      return reply.status(503).send({
        status: "not_ready",
        error: err instanceof Error ? err.message : "Dependency check failed"
      });
    }
  });

  await app.register(
    async (v1) => {
      await v1.register(authRoutes, { prefix: "/auth" });
      await v1.register(usersRoutes, { prefix: "/users" });
      await v1.register(platformsRoutes, { prefix: "/platforms" });
      await v1.register(mediaRoutes, { prefix: "/media" });
      await v1.register(storageRoutes, { prefix: "/storage" });
      await v1.register(processingRoutes, { prefix: "/processing" });
      await v1.register(downloadsRoutes, { prefix: "/downloads" });
      await v1.register(subscriptionsRoutes, { prefix: "/subscriptions" });
      await v1.register(paymentsRoutes, { prefix: "/payments" });
      await v1.register(usageRoutes, { prefix: "/usage" });
      await v1.register(notificationsRoutes, { prefix: "/notifications" });
      await v1.register(supportRoutes, { prefix: "/support" });
      await v1.register(adminRoutes, { prefix: "/admin" });
    },
    { prefix: "/api/v1" }
  );

  return app;
}
