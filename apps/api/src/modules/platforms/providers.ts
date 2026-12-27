import type {
  IntegrationStatus,
  MediaInspectionResult,
  PlatformSlug,
  ToolCategory
} from "@mediaflow/types";
import {
  extractYouTubeVideoId,
  isHostAllowedForPlatform
} from "@mediaflow/shared";
import { getEnv } from "../../config/env.js";
import { recordExternalApiUsage } from "../usage/usage.service.js";
import { AppError } from "../../lib/errors.js";

export function getLivePlatformIntegrationStatus(slug: PlatformSlug): IntegrationStatus {
  const env = getEnv();
  switch (slug) {
    case "upload":
      return "CONNECTED";
    case "youtube":
      return env.YOUTUBE_API_KEY ? "CONNECTED" : "REQUIRES_AUTHORIZATION";
    case "instagram":
    case "facebook":
      return env.META_APP_ID && env.META_APP_SECRET ? "AVAILABLE" : "REQUIRES_AUTHORIZATION";
    case "tiktok":
      return env.TIKTOK_CLIENT_KEY && env.TIKTOK_CLIENT_SECRET
        ? "AVAILABLE"
        : "REQUIRES_AUTHORIZATION";
    case "x-twitter":
      return env.X_BEARER_TOKEN ? "AVAILABLE" : "REQUIRES_AUTHORIZATION";
    case "snapchat":
      return "UNSUPPORTED";
    default:
      return "UNSUPPORTED";
  }
}

export function getLiveSttStatus(): IntegrationStatus {
  const env = getEnv();
  if (env.STT_PROVIDER === "openai_whisper" && env.OPENAI_API_KEY) return "CONNECTED";
  if (env.STT_PROVIDER === "deepgram" && env.DEEPGRAM_API_KEY) return "CONNECTED";
  return "REQUIRES_AUTHORIZATION";
}

function parseIso8601Duration(iso: string | undefined): number | null {
  if (!iso) return null;
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso);
  if (!m) return null;
  return (Number(m[1] ?? 0) * 3600) + (Number(m[2] ?? 0) * 60) + Number(m[3] ?? 0);
}

export async function inspectYouTubeUrl(params: {
  sourceUrl: string;
  toolCategory: ToolCategory;
  userId?: string;
}): Promise<MediaInspectionResult> {
  const env = getEnv();
  if (!isHostAllowedForPlatform(params.sourceUrl, "youtube")) {
    throw AppError.badRequest("Please enter a valid youtube.com or youtu.be URL.");
  }
  const videoId = extractYouTubeVideoId(params.sourceUrl);
  if (!videoId) {
    throw AppError.badRequest("Could not extract a valid 11-character YouTube video ID from the URL.");
  }

  if (!env.YOUTUBE_API_KEY) {
    // Official public YouTube oEmbed + public thumbnail CDN (no API key required; no stream downloading)
    let title = `YouTube Video (${videoId})`;
    let author: string | undefined;
    try {
      const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
        `https://www.youtube.com/watch?v=${videoId}`
      )}&format=json`;
      const oembedRes = await fetch(oembedUrl, { signal: AbortSignal.timeout(6000) });
      if (oembedRes.ok) {
        const oembed = (await oembedRes.json()) as { title?: string; author_name?: string };
        if (oembed.title) title = oembed.title;
        if (oembed.author_name) author = oembed.author_name;
      }
    } catch {
      // Fallback to video ID title if oEmbed times out
    }

    const candidates: Array<{ label: string; width: number; height: number; file: string }> = [
      { label: "maxres", width: 1280, height: 720, file: "maxresdefault.jpg" },
      { label: "sd", width: 640, height: 480, file: "sddefault.jpg" },
      { label: "high", width: 480, height: 360, file: "hqdefault.jpg" },
      { label: "medium", width: 320, height: 180, file: "mqdefault.jpg" }
    ];

    const thumbEntries: Array<{ label: string; url: string; width?: number; height?: number }> = [];
    await Promise.all(
      candidates.map(async (c) => {
        const url = `https://i.ytimg.com/vi/${videoId}/${c.file}`;
        try {
          const head = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(4000) });
          if (head.ok) {
            thumbEntries.push({ label: c.label, url, width: c.width, height: c.height });
          }
        } catch {
          // Skip unavailable variant
        }
      })
    );
    thumbEntries.sort((a, b) => (b.width ?? 0) - (a.width ?? 0));

    return {
      platform: "youtube",
      sourceType: "URL",
      integrationStatus: thumbEntries.length > 0 ? "CONNECTED" : "AVAILABLE",
      sourceUrl: params.sourceUrl,
      externalId: videoId,
      title,
      author,
      thumbnails: thumbEntries,
      supportedOptions: thumbEntries.map((t) => ({
        id: `thumb_${t.label}`,
        label: `${t.label.toUpperCase()} Thumbnail`,
        detail: t.width && t.height ? `${t.width} × ${t.height}px • Official JPG` : "Official thumbnail",
        mimeType: "image/jpeg",
        resolution: t.width && t.height ? `${t.width}x${t.height}` : undefined,
        available: true
      })),
      notice:
        params.toolCategory === "AUDIO" || params.toolCategory === "VIDEO"
          ? "Official video title and verified thumbnails are loaded below via YouTube oEmbed (no API key needed). Video/audio stream ripping from YouTube URLs is disabled to comply with YouTube & Play Store policies — use the Instant Browser Converter below for files you own."
          : "Official video details and verified thumbnails retrieved via YouTube oEmbed (no API key required).",
      canProcess: thumbEntries.length > 0
    };
  }

  const start = Date.now();
  const apiUrl = new URL("https://www.googleapis.com/youtube/v3/videos");
  apiUrl.searchParams.set("part", "snippet,contentDetails");
  apiUrl.searchParams.set("id", videoId);
  apiUrl.searchParams.set("key", env.YOUTUBE_API_KEY);

  const response = await fetch(apiUrl.toString(), {
    signal: AbortSignal.timeout(8000)
  });

  await recordExternalApiUsage({
    userId: params.userId,
    provider: "youtube_data_api_v3",
    endpoint: "/videos",
    statusCode: response.status,
    latencyMs: Date.now() - start,
    quotaUnits: 1
  });

  if (!response.ok) {
    throw AppError.unavailable(
      `YouTube Data API returned HTTP ${response.status}. Check API key quota and restrictions.`
    );
  }

  const json = (await response.json()) as {
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        channelTitle?: string;
        thumbnails?: Record<string, { url: string; width?: number; height?: number }>;
      };
      contentDetails?: { duration?: string; caption?: string };
    }>;
  };

  const item = json.items?.[0];
  if (!item) {
    throw AppError.notFound("Video not found or unavailable via YouTube Data API.");
  }

  const thumbs = item.snippet?.thumbnails ?? {};
  const thumbEntries = Object.entries(thumbs).map(([label, t]) => ({
    label,
    url: t.url,
    width: t.width,
    height: t.height
  }));

  if (params.toolCategory === "IMAGE") {
    return {
      platform: "youtube",
      sourceType: "URL",
      integrationStatus: "CONNECTED",
      sourceUrl: params.sourceUrl,
      externalId: videoId,
      title: item.snippet?.title ?? videoId,
      author: item.snippet?.channelTitle,
      durationSeconds: parseIso8601Duration(item.contentDetails?.duration),
      thumbnails: thumbEntries,
      supportedOptions: thumbEntries.map((t) => ({
        id: `thumb_${t.label}`,
        label: `${t.label.toUpperCase()} Thumbnail`,
        detail: t.width && t.height ? `${t.width} × ${t.height}px` : "Official thumbnail",
        mimeType: "image/jpeg",
        resolution: t.width && t.height ? `${t.width}x${t.height}` : undefined,
        available: true
      })),
      notice:
        "Thumbnail variants shown above are returned directly from the official YouTube Data API v3.",
      canProcess: thumbEntries.length > 0
    };
  }

  if (params.toolCategory === "AUDIO") {
    return {
      platform: "youtube",
      sourceType: "URL",
      integrationStatus: "UNSUPPORTED",
      sourceUrl: params.sourceUrl,
      externalId: videoId,
      title: item.snippet?.title ?? videoId,
      author: item.snippet?.channelTitle,
      durationSeconds: parseIso8601Duration(item.contentDetails?.duration),
      thumbnails: thumbEntries,
      supportedOptions: [],
      notice:
        "MediaFlow respects YouTube Terms of Service and does not extract or download audio streams from YouTube URLs. Upload an audio/video file you own to convert it with FFmpeg.",
      canProcess: false
    };
  }

  if (params.toolCategory === "TRANSCRIPTION") {
    return {
      platform: "youtube",
      sourceType: "URL",
      integrationStatus: "REQUIRES_AUTHORIZATION",
      sourceUrl: params.sourceUrl,
      externalId: videoId,
      title: item.snippet?.title ?? videoId,
      author: item.snippet?.channelTitle,
      durationSeconds: parseIso8601Duration(item.contentDetails?.duration),
      thumbnails: thumbEntries,
      supportedOptions: [],
      notice:
        "YouTube Data API caption downloads require channel-owner OAuth consent (youtube.force-ssl). Connect your authorized account or upload your own media file for transcription.",
      canProcess: false
    };
  }

  return {
    platform: "youtube",
    sourceType: "URL",
    integrationStatus: "CONNECTED",
    sourceUrl: params.sourceUrl,
    externalId: videoId,
    title: item.snippet?.title ?? videoId,
    author: item.snippet?.channelTitle,
    durationSeconds: parseIso8601Duration(item.contentDetails?.duration),
    thumbnails: thumbEntries,
    supportedOptions: [
      {
        id: "metadata_json",
        label: "Official Metadata Export (JSON)",
        detail: "Title, channel, duration, and available thumbnail links",
        mimeType: "application/json",
        available: true
      }
    ],
    notice:
      "YouTube video stream downloading is intentionally disabled to comply with YouTube API Terms. You can export official metadata or upload a video you own for FFmpeg transcoding.",
    canProcess: true
  };
}

export async function inspectAuthorizedSocialUrl(params: {
  platform: PlatformSlug;
  sourceUrl: string;
  toolCategory: ToolCategory;
}): Promise<MediaInspectionResult> {
  if (!isHostAllowedForPlatform(params.sourceUrl, params.platform)) {
    throw AppError.badRequest(`The URL does not belong to ${params.platform}.`);
  }

  const status = getLivePlatformIntegrationStatus(params.platform);
  if (params.platform === "snapchat") {
    return {
      platform: "snapchat",
      sourceType: "URL",
      integrationStatus: "UNSUPPORTED",
      sourceUrl: params.sourceUrl,
      title: "Snapchat URL processing is not supported",
      thumbnails: [],
      supportedOptions: [],
      notice:
        "Snapchat does not provide a public URL media API. Please export your own media from Snapchat and use the Upload tab to convert, compress, or transcribe it.",
      canProcess: false
    };
  }

  return {
    platform: params.platform,
    sourceType: "URL",
    integrationStatus: status,
    sourceUrl: params.sourceUrl,
    title: `${params.platform} authorized integration`,
    thumbnails: [],
    supportedOptions: [],
    notice:
      status === "REQUIRES_AUTHORIZATION"
        ? `Official ${params.platform} API credentials and user OAuth review are required to inspect URLs. No scraping is performed. Use Direct File Upload for media you own.`
        : `Connect your authorized ${params.platform} creator account via OAuth to access permitted media metadata, or upload your own media file directly.`,
    canProcess: false
  };
}

export function getUploadProcessingOptions(toolCategory: ToolCategory) {
  switch (toolCategory) {
    case "VIDEO":
      return [
        {
          id: "video_mp4_source",
          label: "MP4 (Source Resolution)",
          detail: "H.264 + AAC, preserves original dimensions without upscaling",
          mimeType: "video/mp4",
          container: "mp4",
          available: true
        },
        {
          id: "video_mp4_1080p",
          label: "MP4 (Max 1080p)",
          detail: "Downscales only if source exceeds 1080p",
          mimeType: "video/mp4",
          resolution: "1080p max",
          container: "mp4",
          available: true
        },
        {
          id: "video_mp4_720p",
          label: "MP4 (Max 720p)",
          detail: "Balanced quality and smaller file size",
          mimeType: "video/mp4",
          resolution: "720p max",
          container: "mp4",
          available: true
        },
        {
          id: "video_mp4_480p",
          label: "MP4 (Max 480p)",
          detail: "Compact file for quick sharing",
          mimeType: "video/mp4",
          resolution: "480p max",
          container: "mp4",
          available: true
        }
      ];
    case "AUDIO":
      return [
        {
          id: "audio_mp3_192",
          label: "MP3 (192 kbps)",
          detail: "Widely compatible stereo audio",
          mimeType: "audio/mpeg",
          bitrate: "192 kbps",
          container: "mp3",
          available: true
        },
        {
          id: "audio_m4a_192",
          label: "M4A / AAC (192 kbps)",
          detail: "High efficiency modern audio",
          mimeType: "audio/mp4",
          bitrate: "192 kbps",
          container: "m4a",
          available: true
        },
        {
          id: "audio_wav",
          label: "WAV (PCM Uncompressed)",
          detail: "Lossless editing-ready audio",
          mimeType: "audio/wav",
          container: "wav",
          available: true
        }
      ];
    case "IMAGE":
      return [
        {
          id: "image_webp",
          label: "WebP (Optimized)",
          detail: "Small modern image or video poster frame",
          mimeType: "image/webp",
          container: "webp",
          available: true
        },
        {
          id: "image_png",
          label: "PNG (Lossless)",
          detail: "Sharp graphics or frame snapshot",
          mimeType: "image/png",
          container: "png",
          available: true
        },
        {
          id: "image_jpg",
          label: "JPEG (High Quality)",
          detail: "Universal compatibility",
          mimeType: "image/jpeg",
          container: "jpg",
          available: true
        }
      ];
    case "TRANSCRIPTION": {
      const sttStatus = getLiveSttStatus();
      const available = sttStatus === "CONNECTED";
      return [
        {
          id: "transcript_txt",
          label: "Plain Text (.txt)",
          detail: "Clean spoken transcript",
          mimeType: "text/plain",
          available,
          unavailableReason: available
            ? undefined
            : "Configure STT_PROVIDER (openai_whisper or deepgram) to enable transcription."
        },
        {
          id: "transcript_srt",
          label: "Subtitles (.srt)",
          detail: "Timestamped subtitle file",
          mimeType: "application/x-subrip",
          available,
          unavailableReason: available
            ? undefined
            : "Configure STT_PROVIDER to enable subtitle transcription."
        }
      ];
    }
  }
}
