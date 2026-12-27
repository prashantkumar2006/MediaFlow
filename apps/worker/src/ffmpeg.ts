import { spawn } from "node:child_process";

export interface ProbeMetadata {
  durationSeconds: number | null;
  width: number | null;
  height: number | null;
  codec: string | null;
}

const FFMPEG_PATH = process.env.FFMPEG_PATH || "ffmpeg";
const FFPROBE_PATH = process.env.FFPROBE_PATH || "ffprobe";

export async function probeMedia(filePath: string): Promise<ProbeMetadata> {
  return new Promise((resolve) => {
    const args = [
      "-v",
      "error",
      "-show_entries",
      "format=duration:stream=width,height,codec_name",
      "-of",
      "json",
      filePath
    ];
    const proc = spawn(FFPROBE_PATH, args, { stdio: ["ignore", "pipe", "ignore"] });
    let stdout = "";
    proc.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    proc.on("error", () => resolve({ durationSeconds: null, width: null, height: null, codec: null }));
    proc.on("close", (code) => {
      if (code !== 0) {
        return resolve({ durationSeconds: null, width: null, height: null, codec: null });
      }
      try {
        const parsed = JSON.parse(stdout) as {
          format?: { duration?: string };
          streams?: Array<{ width?: number; height?: number; codec_name?: string }>;
        };
        const videoStream = parsed.streams?.find((s) => s.width && s.height) ?? parsed.streams?.[0];
        const duration = parsed.format?.duration ? Number(parsed.format.duration) : null;
        resolve({
          durationSeconds: duration && Number.isFinite(duration) ? Math.round(duration) : null,
          width: videoStream?.width ?? null,
          height: videoStream?.height ?? null,
          codec: videoStream?.codec_name ?? null
        });
      } catch {
        resolve({ durationSeconds: null, width: null, height: null, codec: null });
      }
    });
  });
}

export async function runFfmpeg(params: {
  args: string[];
  durationSeconds: number | null;
  timeoutMs: number;
  onProgress: (percent: number) => void;
}): Promise<void> {
  return new Promise((resolve, reject) => {
    const finalArgs = ["-y", "-hide_banner", "-progress", "pipe:1", "-nostats", ...params.args];
    const proc = spawn(FFMPEG_PATH, finalArgs, {
      stdio: ["ignore", "pipe", "pipe"]
    });

    let stderrBuf = "";
    let stdoutBuf = "";
    let lastPercent = -1;

    const timer = setTimeout(() => {
      proc.kill("SIGKILL");
      reject(new Error(`FFmpeg processing exceeded timeout of ${params.timeoutMs / 1000}s.`));
    }, params.timeoutMs);

    proc.stdout.on("data", (chunk: Buffer) => {
      stdoutBuf += chunk.toString("utf8");
      const lines = stdoutBuf.split("\n");
      stdoutBuf = lines.pop() ?? "";
      for (const line of lines) {
        if (line.startsWith("out_time_us=") && params.durationSeconds && params.durationSeconds > 0) {
          const us = Number(line.split("=")[1]);
          if (Number.isFinite(us) && us >= 0) {
            const pct = Math.min(99, Math.max(0, Math.round((us / 1_000_000 / params.durationSeconds) * 100)));
            if (pct !== lastPercent) {
              lastPercent = pct;
              params.onProgress(pct);
            }
          }
        }
      }
    });

    proc.stderr.on("data", (chunk: Buffer) => {
      stderrBuf += chunk.toString("utf8");
      if (stderrBuf.length > 4000) stderrBuf = stderrBuf.slice(-4000);
    });

    proc.on("error", (err) => {
      clearTimeout(timer);
      reject(new Error(`Failed to invoke FFmpeg binary (${FFMPEG_PATH}): ${err.message}`));
    });

    proc.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) return resolve();
      reject(new Error(`FFmpeg exited with code ${code}: ${stderrBuf.trim().slice(-400)}`));
    });
  });
}

export function buildFfmpegArgs(optionId: string, inputPath: string, outputPath: string): {
  args: string[];
  extension: string;
  mimeType: string;
} {
  switch (optionId) {
    case "video_mp4_source":
      return {
        extension: "mp4",
        mimeType: "video/mp4",
        args: ["-i", inputPath, "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", outputPath]
      };
    case "video_mp4_1080p":
      return {
        extension: "mp4",
        mimeType: "video/mp4",
        args: ["-i", inputPath, "-vf", "scale='min(1920,iw)':'min(1080,ih)':force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", outputPath]
      };
    case "video_mp4_720p":
      return {
        extension: "mp4",
        mimeType: "video/mp4",
        args: ["-i", inputPath, "-vf", "scale='min(1280,iw)':'min(720,ih)':force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "24", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", outputPath]
      };
    case "video_mp4_480p":
      return {
        extension: "mp4",
        mimeType: "video/mp4",
        args: ["-i", inputPath, "-vf", "scale='min(854,iw)':'min(480,ih)':force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2", "-c:v", "libx264", "-preset", "veryfast", "-crf", "25", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", outputPath]
      };
    case "audio_mp3_192":
      return {
        extension: "mp3",
        mimeType: "audio/mpeg",
        args: ["-i", inputPath, "-vn", "-acodec", "libmp3lame", "-b:a", "192k", outputPath]
      };
    case "audio_m4a_192":
      return {
        extension: "m4a",
        mimeType: "audio/mp4",
        args: ["-i", inputPath, "-vn", "-c:a", "aac", "-b:a", "192k", outputPath]
      };
    case "audio_wav":
      return {
        extension: "wav",
        mimeType: "audio/wav",
        args: ["-i", inputPath, "-vn", "-c:a", "pcm_s16le", outputPath]
      };
    case "image_webp":
      return {
        extension: "webp",
        mimeType: "image/webp",
        args: ["-i", inputPath, "-frames:v", "1", "-quality", "85", outputPath]
      };
    case "image_png":
      return {
        extension: "png",
        mimeType: "image/png",
        args: ["-i", inputPath, "-frames:v", "1", outputPath]
      };
    case "image_jpg":
      return {
        extension: "jpg",
        mimeType: "image/jpeg",
        args: ["-i", inputPath, "-frames:v", "1", "-q:v", "2", outputPath]
      };
    default:
      throw new Error(`Unsupported FFmpeg preset: ${optionId}`);
  }
}
