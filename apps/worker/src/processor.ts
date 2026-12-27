import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { PrismaClient } from "@prisma/client";
import type { Redis } from "ioredis";
import { extractYouTubeVideoId, REDIS_CHANNELS } from "@mediaflow/shared";
import { buildFfmpegArgs, probeMedia, runFfmpeg } from "./ffmpeg.js";
import { transcribeAudioFile } from "./stt.js";

const TEMP_ROOT = process.env.WORKER_TEMP_DIR || "/tmp/mediaflow-worker";
const JOB_TIMEOUT_MS = Number(process.env.JOB_TIMEOUT_SECONDS || 600) * 1000;
const BUCKET = process.env.STORAGE_BUCKET || "mediaflow-private";

export function createWorkerS3(): S3Client {
  return new S3Client({
    region: process.env.STORAGE_REGION || "auto",
    endpoint: process.env.STORAGE_ENDPOINT || undefined,
    forcePathStyle: process.env.STORAGE_FORCE_PATH_STYLE === "true",
    credentials:
      process.env.STORAGE_ACCESS_KEY_ID && process.env.STORAGE_SECRET_ACCESS_KEY
        ? {
            accessKeyId: process.env.STORAGE_ACCESS_KEY_ID,
            secretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY
          }
        : undefined
  });
}

async function publishProgress(
  prisma: PrismaClient,
  redis: Redis,
  jobId: string,
  status: "VALIDATING" | "PROCESSING" | "COMPLETED" | "FAILED" | "CANCELLED",
  stage: string,
  progress: number | null,
  extra?: { errorCode?: string; errorMessage?: string; resultText?: string; outputFileId?: string }
) {
  const now = new Date();
  await prisma.mediaJob.update({
    where: { id: jobId },
    data: {
      status,
      stage,
      progress,
      ...(status === "PROCESSING" && !extra?.errorCode ? { startedAt: now } : {}),
      ...(status === "COMPLETED" ? { completedAt: now, progress: 100 } : {}),
      ...(status === "FAILED" ? { errorCode: extra?.errorCode ?? "PROCESSING_FAILED", errorMessage: extra?.errorMessage } : {}),
      ...(extra?.resultText !== undefined ? { resultText: extra.resultText } : {}),
      ...(extra?.outputFileId ? { outputFileId: extra.outputFileId } : {}),
      history: {
        create: {
          status,
          stage,
          progress: status === "COMPLETED" ? 100 : progress,
          message: extra?.errorMessage
        }
      }
    }
  });

  await redis.publish(
    REDIS_CHANNELS.JOB_PROGRESS,
    JSON.stringify({
      jobId,
      status,
      progress: status === "COMPLETED" ? 100 : progress,
      stage,
      errorCode: extra?.errorCode ?? null,
      updatedAt: now.toISOString()
    })
  );
}

export async function processMediaJob(params: {
  prisma: PrismaClient;
  redis: Redis;
  s3: S3Client;
  jobId: string;
}) {
  const { prisma, redis, s3, jobId } = params;
  const job = await prisma.mediaJob.findUnique({
    where: { id: jobId },
    include: { inputFile: true, platform: true }
  });
  if (!job || job.deletedAt || job.status === "CANCELLED") return;

  const workDir = path.join(TEMP_ROOT, jobId);
  await fsp.mkdir(workDir, { recursive: true });

  try {
    await publishProgress(prisma, redis, jobId, "VALIDATING", "Validating request & source", null);

    if (job.sourceType === "URL" && job.platform.slug === "youtube") {
      const apiKey = process.env.YOUTUBE_API_KEY;
      if (!apiKey) {
        throw new Error("YOUTUBE_API_KEY is not configured on the worker.");
      }
      const videoId = job.sourceUrl ? extractYouTubeVideoId(job.sourceUrl) : null;
      if (!videoId) throw new Error("Invalid YouTube video URL.");

      await publishProgress(prisma, redis, jobId, "PROCESSING", "Fetching official YouTube Data API v3 record", null);
      const apiUrl = `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails&id=${encodeURIComponent(videoId)}&key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(apiUrl, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) throw new Error(`YouTube API returned HTTP ${res.status}.`);
      const json = (await res.json()) as {
        items?: Array<{
          snippet?: {
            title?: string;
            channelTitle?: string;
            thumbnails?: Record<string, { url: string; width?: number; height?: number }>;
          };
          contentDetails?: { duration?: string };
        }>;
      };
      const item = json.items?.[0];
      if (!item) throw new Error("YouTube video not found.");

      const thumbs = item.snippet?.thumbnails ?? {};
      let outBuffer: Buffer;
      let ext = "json";
      let mimeType = "application/json";
      let outName = `youtube-${videoId}-metadata.json`;
      let kind: "PROCESSED_OUTPUT" | "THUMBNAIL" = "PROCESSED_OUTPUT";

      if (job.selectedOptionId.startsWith("thumb_")) {
        const key = job.selectedOptionId.replace(/^thumb_/, "");
        const thumb = thumbs[key] ?? thumbs.high ?? thumbs.default;
        if (!thumb?.url) throw new Error("Requested thumbnail variant is not available.");
        const imgRes = await fetch(thumb.url, { signal: AbortSignal.timeout(10000) });
        if (!imgRes.ok) throw new Error("Failed to retrieve official thumbnail image.");
        outBuffer = Buffer.from(await imgRes.arrayBuffer());
        ext = "jpg";
        mimeType = "image/jpeg";
        outName = `youtube-${videoId}-${key}.jpg`;
        kind = "THUMBNAIL";
      } else {
        outBuffer = Buffer.from(
          JSON.stringify({ videoId, snippet: item.snippet, contentDetails: item.contentDetails }, null, 2),
          "utf8"
        );
      }

      const objectKey = `outputs/${job.userId}/${crypto.randomUUID()}.${ext}`;
      await s3.send(
        new PutObjectCommand({ Bucket: BUCKET, Key: objectKey, Body: outBuffer, ContentType: mimeType })
      );

      const outputFile = await prisma.mediaFile.create({
        data: {
          userId: job.userId,
          kind,
          bucket: BUCKET,
          objectKey,
          originalName: outName,
          mimeType,
          sizeBytes: BigInt(outBuffer.byteLength),
          isUploaded: true,
          scanStatus: "PASSED_INTERNAL",
          expiresAt: job.expiresAt
        }
      });

      await prisma.mediaMetadata.upsert({
        where: { jobId },
        update: { title: item.snippet?.title, author: item.snippet?.channelTitle },
        create: {
          jobId,
          externalId: videoId,
          title: item.snippet?.title,
          author: item.snippet?.channelTitle,
          thumbnailUrl: thumbs.high?.url ?? thumbs.default?.url ?? null
        }
      });

      await publishProgress(prisma, redis, jobId, "COMPLETED", "Completed", 100, {
        outputFileId: outputFile.id
      });
      return;
    }

    if (job.sourceType !== "UPLOAD" || !job.inputFile) {
      throw new Error("Only authorized uploaded files or official YouTube Data API requests are supported.");
    }

    // Download input object from private bucket
    const extIn = path.extname(job.inputFile.originalName).replace(/[^a-zA-Z0-9.]/g, "") || ".bin";
    const inputPath = path.join(workDir, `input${extIn}`);
    const obj = await s3.send(
      new GetObjectCommand({ Bucket: job.inputFile.bucket, Key: job.inputFile.objectKey })
    );
    if (!obj.Body) throw new Error("Empty object body from storage.");
    await pipeline(obj.Body as NodeJS.ReadableStream, fs.createWriteStream(inputPath));

    const meta = await probeMedia(inputPath);
    await prisma.mediaMetadata.upsert({
      where: { jobId },
      update: { ...meta },
      create: { jobId, title: job.inputFile.originalName, ...meta }
    });

    if (job.toolCategory === "TRANSCRIPTION") {
      await publishProgress(prisma, redis, jobId, "PROCESSING", "Extracting audio for transcription", null);
      const audioPath = path.join(workDir, "audio.mp3");
      await runFfmpeg({
        args: ["-i", inputPath, "-vn", "-ac", "1", "-ar", "16000", "-b:a", "64k", audioPath],
        durationSeconds: meta.durationSeconds,
        timeoutMs: JOB_TIMEOUT_MS,
        onProgress: (p) => {
          void publishProgress(prisma, redis, jobId, "PROCESSING", "Preparing audio track", Math.round(p * 0.5));
        }
      });

      await publishProgress(prisma, redis, jobId, "PROCESSING", "Transcribing speech with configured STT provider", null);
      const fmt = job.selectedOptionId === "transcript_srt" ? "srt" : "txt";
      const transcript = await transcribeAudioFile({
        filePath: audioPath,
        language: job.language,
        format: fmt
      });
      const buf = Buffer.from(transcript, "utf8");
      const objectKey = `outputs/${job.userId}/${crypto.randomUUID()}.${fmt}`;
      const mimeType = fmt === "srt" ? "application/x-subrip" : "text/plain";
      await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: objectKey, Body: buf, ContentType: mimeType }));

      const base = path.parse(job.inputFile.originalName).name;
      const outFile = await prisma.mediaFile.create({
        data: {
          userId: job.userId,
          kind: "TRANSCRIPT",
          bucket: BUCKET,
          objectKey,
          originalName: `${base}.${fmt}`,
          mimeType,
          sizeBytes: BigInt(buf.byteLength),
          isUploaded: true,
          scanStatus: "PASSED_INTERNAL",
          expiresAt: job.expiresAt
        }
      });

      await publishProgress(prisma, redis, jobId, "COMPLETED", "Transcription completed", 100, {
        outputFileId: outFile.id,
        resultText: transcript.slice(0, 20000)
      });
      return;
    }

    // FFmpeg Video / Audio / Image processing
    const dummyOut = path.join(workDir, "output");
    const spec = buildFfmpegArgs(job.selectedOptionId, inputPath, dummyOut);
    const outputPath = `${dummyOut}.${spec.extension}`;
    const args = buildFfmpegArgs(job.selectedOptionId, inputPath, outputPath).args;

    await publishProgress(prisma, redis, jobId, "PROCESSING", "Processing with FFmpeg", 0);
    await runFfmpeg({
      args,
      durationSeconds: meta.durationSeconds,
      timeoutMs: JOB_TIMEOUT_MS,
      onProgress: (pct) => {
        void publishProgress(prisma, redis, jobId, "PROCESSING", "Processing with FFmpeg", pct);
      }
    });

    const stat = await fsp.stat(outputPath);
    const objectKey = `outputs/${job.userId}/${crypto.randomUUID()}.${spec.extension}`;
    await s3.send(
      new PutObjectCommand({
        Bucket: BUCKET,
        Key: objectKey,
        Body: fs.createReadStream(outputPath),
        ContentLength: stat.size,
        ContentType: spec.mimeType
      })
    );

    const baseName = path.parse(job.inputFile.originalName).name;
    const outFile = await prisma.mediaFile.create({
      data: {
        userId: job.userId,
        kind: job.toolCategory === "IMAGE" ? "THUMBNAIL" : "PROCESSED_OUTPUT",
        bucket: BUCKET,
        objectKey,
        originalName: `${baseName}-${job.selectedOptionId}.${spec.extension}`,
        mimeType: spec.mimeType,
        sizeBytes: BigInt(stat.size),
        isUploaded: true,
        scanStatus: "PASSED_INTERNAL",
        expiresAt: job.expiresAt
      }
    });

    await publishProgress(prisma, redis, jobId, "COMPLETED", "Processing completed", 100, {
      outputFileId: outFile.id
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown processing failure";
    await publishProgress(prisma, redis, jobId, "FAILED", "Processing failed", null, {
      errorCode: "PROCESSING_FAILED",
      errorMessage: message.slice(0, 500)
    });
    throw err;
  } finally {
    await fsp.rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
