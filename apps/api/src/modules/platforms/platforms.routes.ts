import type { FastifyInstance } from "fastify";
import { PLATFORM_REGISTRY, UPLOAD_ONLY_PLATFORM } from "@mediaflow/shared";
import type { PlatformSlug } from "@mediaflow/types";
import { prisma } from "../../lib/prisma.js";
import { getLivePlatformIntegrationStatus, getLiveSttStatus } from "./providers.js";

export async function platformsRoutes(fastify: FastifyInstance) {
  fastify.get("/", async () => {
    const dbPlatforms = await prisma.platform.findMany().catch(() => []);
    const dbMap = new Map(dbPlatforms.map((p) => [p.slug, p]));
    const sttStatus = getLiveSttStatus();

    const items = [...PLATFORM_REGISTRY, UPLOAD_ONLY_PLATFORM].map((def) => {
      const dbRow = dbMap.get(def.slug);
      const liveStatus = getLivePlatformIntegrationStatus(def.slug as PlatformSlug);
      return {
        ...def,
        isEnabled: dbRow?.isEnabled ?? true,
        integrationStatus: dbRow && !dbRow.isEnabled ? "TEMPORARILY_UNAVAILABLE" : liveStatus,
        tools: def.tools.map((tool) => {
          if (tool.category === "TRANSCRIPTION") {
            return {
              ...tool,
              integrationStatus: sttStatus === "CONNECTED" ? "CONNECTED" : tool.integrationStatus
            };
          }
          if (tool.supportsUrl && !tool.supportsUpload && liveStatus !== "CONNECTED") {
            return { ...tool, integrationStatus: liveStatus };
          }
          return tool;
        })
      };
    });

    return {
      items,
      sttStatus,
      checkedAt: new Date().toISOString()
    };
  });

  fastify.get("/:slug", async (req, reply) => {
    const { slug } = req.params as { slug: string };
    const def = [...PLATFORM_REGISTRY, UPLOAD_ONLY_PLATFORM].find((p) => p.slug === slug);
    if (!def) {
      return reply.status(404).send({
        error: { code: "NOT_FOUND", message: `Platform '${slug}' not found.` }
      });
    }
    const dbRow = await prisma.platform.findUnique({ where: { slug } }).catch(() => null);
    return {
      ...def,
      isEnabled: dbRow?.isEnabled ?? true,
      integrationStatus:
        dbRow && !dbRow.isEnabled
          ? "TEMPORARILY_UNAVAILABLE"
          : getLivePlatformIntegrationStatus(def.slug as PlatformSlug)
    };
  });
}
