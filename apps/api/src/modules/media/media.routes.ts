import type { FastifyInstance } from "fastify";
import { inspectMediaSchema } from "@mediaflow/validation";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../lib/errors.js";
import {
  getLiveSttStatus,
  getUploadProcessingOptions,
  inspectAuthorizedSocialUrl,
  inspectYouTubeUrl
} from "../platforms/providers.js";

export async function mediaRoutes(fastify: FastifyInstance) {
  const THUMB_VARIANTS: Record<string, string> = {
    maxres: "maxresdefault.jpg",
    sd: "sddefault.jpg",
    high: "hqdefault.jpg",
    medium: "mqdefault.jpg"
  };

  fastify.get(
    "/thumbnail-download",
    { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const q = req.query as { videoId?: string; variant?: string };
      const videoId = q.videoId?.trim() || "";
      const variant = q.variant?.trim().toLowerCase() || "high";
      if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
        throw AppError.badRequest("Invalid YouTube video ID.");
      }
      const file = THUMB_VARIANTS[variant];
      if (!file) {
        throw AppError.badRequest("Unsupported thumbnail variant.");
      }
      const url = `https://i.ytimg.com/vi/${videoId}/${file}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) {
        throw AppError.notFound("Requested official thumbnail variant is not available.");
      }
      const buf = Buffer.from(await res.arrayBuffer());
      reply.header("Content-Type", "image/jpeg");
      reply.header(
        "Content-Disposition",
        `attachment; filename="youtube-${videoId}-${variant}.jpg"`
      );
      reply.header("Cache-Control", "public, max-age=3600");
      return reply.send(buf);
    }
  );

  fastify.post(
    "/inspect",
    {
      preHandler: [fastify.optionalAuth],
      config: { rateLimit: { max: 30, timeWindow: "1 minute" } }
    },
    async (req) => {
      const data = inspectMediaSchema.parse(req.body);

      if (data.sourceType === "UPLOAD") {
        if (!req.auth) {
          throw AppError.unauthorized("Sign in to inspect your uploaded files.");
        }
        const file = await prisma.mediaFile.findUnique({ where: { id: data.mediaFileId } });
        if (!file || file.deletedAt || file.userId !== req.auth.userId) {
          throw AppError.notFound("Uploaded file not found.");
        }
        if (!file.isUploaded) {
          throw AppError.badRequest("File upload has not been confirmed yet.");
        }
        const options = getUploadProcessingOptions(data.toolCategory);
        const canProcess = options.some((o) => o.available);
        return {
          platform: data.platform,
          sourceType: "UPLOAD",
          integrationStatus:
            data.toolCategory === "TRANSCRIPTION" ? getLiveSttStatus() : "CONNECTED",
          title: file.originalName,
          thumbnails: [],
          supportedOptions: options,
          notice: canProcess
            ? `Ready to process '${file.originalName}' (${file.mimeType}). Actual dimensions and duration are verified by FFmpeg inside the worker.`
            : "This tool requires an external Speech-to-Text provider (STT_PROVIDER) to be configured.",
          canProcess
        };
      }

      if (data.platform === "youtube") {
        return inspectYouTubeUrl({
          sourceUrl: data.sourceUrl!,
          toolCategory: data.toolCategory,
          userId: req.auth?.userId
        });
      }

      if (data.platform === "upload") {
        throw AppError.badRequest("Direct Upload mode requires uploading a file, not a URL.");
      }

      return inspectAuthorizedSocialUrl({
        platform: data.platform,
        sourceUrl: data.sourceUrl!,
        toolCategory: data.toolCategory
      });
    }
  );
}
