import { buildApp } from "./app.js";
import { getEnv } from "./config/env.js";
import { prisma } from "./lib/prisma.js";
import { closeRedisResources } from "./lib/redis.js";

async function start() {
  const env = getEnv();
  const app = await buildApp();

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, "Gracefully shutting down MediaFlow API...");
    await app.close();
    await closeRedisResources();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));

  await app.listen({ port: env.API_PORT, host: env.API_HOST });
  app.log.info(`MediaFlow API listening on http://${env.API_HOST}:${env.API_PORT}`);
}

start().catch((err) => {
  console.error("Failed to start MediaFlow API:", err);
  process.exit(1);
});
