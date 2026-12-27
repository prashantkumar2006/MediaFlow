import { PrismaClient } from "@prisma/client";

declare global {
  // eslint-disable-next-line no-var
  var __mediaflowPrisma: PrismaClient | undefined;
}

export const prisma =
  globalThis.__mediaflowPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"]
  });

if (process.env.NODE_ENV !== "production") {
  globalThis.__mediaflowPrisma = prisma;
}
