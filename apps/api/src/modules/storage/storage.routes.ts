import type { FastifyInstance } from "fastify";
import { presignUploadSchema } from "@mediaflow/validation";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../lib/errors.js";
import {
  buildUserObjectKey,
  createPresignedUploadUrl,
  deleteStorageObject,
  verifyObjectExists
} from "./storage.service.js";
import { assertStorageQuotaAvailable, getUserStorageBytes } from "../usage/usage.service.js";

export async function storageRoutes(fastify: FastifyInstance) {
  fastify.post(
    "/presign-upload",
    {
      preHandler: [fastify.authenticate],
      config: { rateLimit: { max: 30, timeWindow: "10 minutes" } }
    },
    async (req, reply) => {
      const data = presignUploadSchema.parse(req.body);
      const entitlement = await assertStorageQuotaAvailable(req.auth!.userId, data.sizeBytes);
      const objectKey = buildUserObjectKey(req.auth!.userId, "inputs", data.fileName);

      const { uploadUrl, expiresInSeconds, bucket } = await createPresignedUploadUrl({
        objectKey,
        mimeType: data.mimeType,
        sizeBytes: data.sizeBytes
      });

      const expiresAt = new Date(Date.now() + entitlement.retentionHours * 3600 * 1000);
      const file = await prisma.mediaFile.create({
        data: {
          userId: req.auth!.userId,
          kind: "INPUT_UPLOAD",
          bucket,
          objectKey,
          originalName: data.fileName,
          mimeType: data.mimeType,
          sizeBytes: BigInt(data.sizeBytes),
          isUploaded: false,
          expiresAt
        }
      });

      return reply.status(201).send({
        fileId: file.id,
        uploadUrl,
        expiresInSeconds,
        expiresAt: expiresAt.toISOString(),
        requiredHeaders: {
          "Content-Type": data.mimeType
        }
      });
    }
  );

  fastify.post(
    "/files/:id/confirm",
    { preHandler: [fastify.authenticate] },
    async (req) => {
      const { id } = req.params as { id: string };
      const file = await prisma.mediaFile.findUnique({ where: { id } });
      if (!file || file.deletedAt || file.userId !== req.auth!.userId) {
        throw AppError.notFound("File record not found.");
      }
      const head = await verifyObjectExists(file.bucket, file.objectKey);
      if (!head.exists) {
        throw AppError.badRequest("Uploaded object not found in storage. Complete the PUT upload first.");
      }
      const actualSize = head.contentLength ? BigInt(head.contentLength) : file.sizeBytes;
      const updated = await prisma.mediaFile.update({
        where: { id: file.id },
        data: { isUploaded: true, sizeBytes: actualSize, scanStatus: "PASSED_BASIC" }
      });
      return {
        file: {
          id: updated.id,
          originalName: updated.originalName,
          mimeType: updated.mimeType,
          sizeBytes: Number(updated.sizeBytes),
          isUploaded: updated.isUploaded,
          expiresAt: updated.expiresAt?.toISOString() ?? null
        }
      };
    }
  );

  fastify.get("/files", { preHandler: [fastify.authenticate] }, async (req) => {
    const [files, totalBytes] = await Promise.all([
      prisma.mediaFile.findMany({
        where: { userId: req.auth!.userId, deletedAt: null },
        orderBy: { createdAt: "desc" },
        take: 100
      }),
      getUserStorageBytes(req.auth!.userId)
    ]);
    return {
      usedBytes: Number(totalBytes),
      items: files.map((f) => ({
        id: f.id,
        kind: f.kind,
        originalName: f.originalName,
        mimeType: f.mimeType,
        sizeBytes: Number(f.sizeBytes),
        isUploaded: f.isUploaded,
        expiresAt: f.expiresAt?.toISOString() ?? null,
        createdAt: f.createdAt.toISOString()
      }))
    };
  });

  fastify.delete("/files/:id", { preHandler: [fastify.authenticate] }, async (req) => {
    const { id } = req.params as { id: string };
    const file = await prisma.mediaFile.findUnique({ where: { id } });
    if (!file || file.deletedAt || file.userId !== req.auth!.userId) {
      throw AppError.notFound("File not found.");
    }
    await deleteStorageObject(file.bucket, file.objectKey).catch((err) =>
      req.log.warn({ err, objectKey: file.objectKey }, "Storage deletion warning")
    );
    await prisma.mediaFile.update({
      where: { id: file.id },
      data: { deletedAt: new Date() }
    });
    return { deleted: true };
  });
}
