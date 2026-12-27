import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const apiDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const prismaBin = path.join(apiDir, "node_modules", "prisma", "build", "index.js");
const tsxBin = path.join(apiDir, "node_modules", ".bin", "tsx");

function runStep(label, command, args, env = process.env) {
  console.log(`[startup] ${label}...`);
  const res = spawnSync(command, args, { cwd: apiDir, env, stdio: "inherit" });
  return res.status === 0;
}

if (process.env.DATABASE_URL && process.env.AUTO_MIGRATE !== "false") {
  let migrateEnv = process.env;
  // Neon's pooled URL (`-pooler.`) can block Prisma migrate advisory locks; derive direct host for migration only.
  if (
    process.env.DIRECT_DATABASE_URL &&
    process.env.DIRECT_DATABASE_URL.includes("-pooler.") &&
    process.env.DIRECT_DATABASE_URL.includes(".neon.tech")
  ) {
    migrateEnv = {
      ...process.env,
      DIRECT_DATABASE_URL: process.env.DIRECT_DATABASE_URL.replace("-pooler.", ".")
    };
    console.log("[startup] Using Neon direct endpoint for schema migration.");
  }

  const migrated = runStep("Applying Prisma database migrations", process.execPath, [prismaBin, "migrate", "deploy"], migrateEnv);
  if (migrated && process.env.AUTO_SEED !== "false") {
    runStep("Seeding roles, platforms, and subscription plans", tsxBin, ["prisma/seed.ts"], migrateEnv);
  } else if (!migrated) {
    console.warn("[startup] Migration step exited non-zero — check DATABASE_URL / DIRECT_DATABASE_URL. Starting API anyway.");
  }
}

console.log("[startup] Launching MediaFlow API server...");
await import("../dist/server.js");
