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
