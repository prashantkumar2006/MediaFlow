import type { FastifyInstance } from "fastify";
import path from "node:path";
import { inspectMediaSchema, safeMediaUrlSchema } from "@mediaflow/validation";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../lib/errors.js";
import {
  getLiveSttStatus,
  getUploadProcessingOptions,
  inspectAuthorizedSocialUrl,
  inspectYouTubeUrl
} from "../platforms/providers.js";

const BLOCKED_SOCIAL_HOSTS = [
  "youtube.com",
  "youtu.be",
  "instagram.com",
  "facebook.com",
  "fb.watch",
  "tiktok.com",
  "snapchat.com",
  "x.com",
  "twitter.com"
];

const MAX_DIRECT_DOWNLOAD_BYTES = 100 * 1024 * 1024; // 100 MB safety cap

function isBlockedSocialHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return BLOCKED_SOCIAL_HOSTS.some((d) => h === d || h.endsWith(`.${d}`));
}

export async function mediaRoutes(fastify: FastifyInstance) {
  fastify.get(
    "/direct-download",
    { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const q = req.query as { url?: string };
      const parsedUrl = safeMediaUrlSchema.parse(q.url ?? "");
      const u = new URL(parsedUrl);
      if (isBlockedSocialHost(u.hostname)) {
        throw AppError.unsupported(
          "Direct download supports only direct media file links you own or have permission to use (.mp4, .mp3, .m4a, .wav, .webm, images). Social platform links (YouTube, Instagram, TikTok, Facebook, Snapchat, X) are not supported."
        );
      }

      // Disable automatic redirects to prevent redirect-based SSRF bypasses
      const res = await fetch(parsedUrl, {
        method: "GET",
        redirect: "error",
        signal: AbortSignal.timeout(20000)
      }).catch((err) => {
        throw AppError.badRequest(
          `Could not fetch direct media URL (${err instanceof Error ? err.message : "network error"}). Redirects and unreachable hosts are blocked.`
        );
      });

      if (!res.ok) {
        throw AppError.badRequest(`Remote server returned HTTP ${res.status}.`);
      }

      const contentType = (res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
      if (
        !contentType.startsWith("video/") &&
        !contentType.startsWith("audio/") &&
        !contentType.startsWith("image/")
      ) {
        throw AppError.badRequest(
          `URL did not return a direct video, audio, or image file (received '${contentType || "unknown"}').`
        );
      }

      const contentLength = Number(res.headers.get("content-length") || 0);
      if (contentLength > MAX_DIRECT_DOWNLOAD_BYTES) {
        throw AppError.badRequest("Direct file exceeds the 100 MB safety limit.");
      }

      const rawBase = path.basename(u.pathname) || "mediaflow-file";
      const safeName = rawBase.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.byteLength > MAX_DIRECT_DOWNLOAD_BYTES) {
        throw AppError.badRequest("Direct file exceeds the 100 MB safety limit.");
      }

      reply.header("Content-Type", contentType);
      reply.header("Content-Disposition", `attachment; filename="${safeName}"`);
      reply.header("X-Content-Type-Options", "nosniff");
      return reply.send(buf);
    }
  );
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
