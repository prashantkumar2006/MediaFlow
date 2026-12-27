import crypto from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getEnv } from "../../config/env.js";

let s3Client: S3Client | null = null;

export function getS3Client(): S3Client {
  if (!s3Client) {
    const env = getEnv();
    s3Client = new S3Client({
      region: env.STORAGE_REGION || "auto",
      endpoint: env.STORAGE_ENDPOINT || undefined,
      forcePathStyle: env.STORAGE_FORCE_PATH_STYLE ?? false,
      credentials:
        env.STORAGE_ACCESS_KEY_ID && env.STORAGE_SECRET_ACCESS_KEY
          ? {
              accessKeyId: env.STORAGE_ACCESS_KEY_ID,
              secretAccessKey: env.STORAGE_SECRET_ACCESS_KEY
            }
          : undefined
    });
  }
  return s3Client;
}

export function buildUserObjectKey(userId: string, kind: "inputs" | "outputs", fileName: string): string {
  const safeExt = fileName.includes(".")
    ? fileName
        .split(".")
        .pop()!
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "")
        .slice(0, 10)
    : "bin";
  const id = crypto.randomUUID();
  return `${kind}/${userId}/${id}.${safeExt || "bin"}`;
}

export async function createPresignedUploadUrl(params: {
  objectKey: string;
  mimeType: string;
  sizeBytes: number;
}): Promise<{ uploadUrl: string; expiresInSeconds: number; bucket: string }> {
  const env = getEnv();
  const client = getS3Client();
  const command = new PutObjectCommand({
    Bucket: env.STORAGE_BUCKET,
    Key: params.objectKey,
    ContentType: params.mimeType,
    ContentLength: params.sizeBytes
  });
  const uploadUrl = await getSignedUrl(client, command, {
    expiresIn: env.STORAGE_SIGNED_UPLOAD_TTL_SECONDS
  });
  return {
    uploadUrl,
    expiresInSeconds: env.STORAGE_SIGNED_UPLOAD_TTL_SECONDS,
    bucket: env.STORAGE_BUCKET
  };
}

export async function createPresignedDownloadUrl(params: {
  bucket: string;
  objectKey: string;
  downloadFileName: string;
}): Promise<{ downloadUrl: string; expiresInSeconds: number }> {
  const env = getEnv();
  const client = getS3Client();
  const safeName = params.downloadFileName.replace(/["\r\n]/g, "_").slice(0, 120);
  const command = new GetObjectCommand({
    Bucket: params.bucket,
    Key: params.objectKey,
    ResponseContentDisposition: `attachment; filename="${safeName}"`
  });
  const downloadUrl = await getSignedUrl(client, command, {
    expiresIn: env.STORAGE_SIGNED_DOWNLOAD_TTL_SECONDS
  });
  return {
    downloadUrl,
    expiresInSeconds: env.STORAGE_SIGNED_DOWNLOAD_TTL_SECONDS
  };
}

export async function verifyObjectExists(bucket: string, objectKey: string): Promise<{
  exists: boolean;
  contentLength?: number;
  contentType?: string;
}> {
  try {
    const client = getS3Client();
    const head = await client.send(
      new HeadObjectCommand({ Bucket: bucket, Key: objectKey })
    );
    return {
      exists: true,
      contentLength: head.ContentLength,
      contentType: head.ContentType
    };
  } catch {
    return { exists: false };
  }
}

export async function deleteStorageObject(bucket: string, objectKey: string): Promise<void> {
  const client = getS3Client();
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey }));
}
