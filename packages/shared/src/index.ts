import type {
  IntegrationStatus,
  PlatformDefinition,
  PlatformSlug
} from "@mediaflow/types";

export const PLATFORM_REGISTRY: PlatformDefinition[] = [
  {
    slug: "youtube",
    name: "YouTube",
    shortLabel: "YouTube",
    tagline: "Metadata • Thumbnails • Captions • Authorized uploads",
    accentColor: "#ff3445",
    glyph: "▶",
    allowedHosts: ["youtube.com", "www.youtube.com", "m.youtube.com", "youtu.be"],
    integrationStatus: "AVAILABLE",
    policyNote:
      "Uses official YouTube Data API v3 for metadata, thumbnails, and authorized caption inspection. Does not bypass DRM or download restricted videos.",
    tools: [
      {
        id: "youtube-video",
        category: "VIDEO",
        name: "YouTube Video Info & Upload Processing",
        description:
          "Inspect official video metadata via YouTube Data API v3, or transcode/resize a video file you own and upload.",
        supportsUrl: true,
        supportsUpload: true,
        requiresOAuth: false,
        integrationStatus: "AVAILABLE",
        statusNote: "Metadata inspection uses YouTube Data API v3; video transcoding works on user-uploaded files."
      },
      {
        id: "youtube-audio",
        category: "AUDIO",
        name: "Authorized Audio Extraction",
        description:
          "Extract MP3, M4A, or WAV audio strictly from media files you own or upload directly.",
        supportsUrl: false,
        supportsUpload: true,
        requiresOAuth: false,
        integrationStatus: "CONNECTED",
        statusNote: "Real FFmpeg processing enabled for user-uploaded authorized media."
      },
      {
        id: "youtube-thumbnail",
        category: "IMAGE",
        name: "YouTube Thumbnail Preview",
        description:
          "Retrieve publicly exposed official thumbnail variants (default, medium, high, maxres when available).",
        supportsUrl: true,
        supportsUpload: true,
        requiresOAuth: false,
        integrationStatus: "AVAILABLE",
        statusNote: "Returns only thumbnail URLs confirmed available by YouTube."
      },
      {
        id: "youtube-transcription",
        category: "TRANSCRIPTION",
        name: "YouTube Transcription",
        description:
          "Retrieve authorized caption tracks via OAuth or transcribe uploaded audio/video with a configured STT engine.",
        supportsUrl: true,
        supportsUpload: true,
        requiresOAuth: true,
        integrationStatus: "REQUIRES_AUTHORIZATION",
        statusNote: "Caption download requires YouTube OAuth ownership; upload transcription requires STT_PROVIDER."
      }
    ]
  },
  {
    slug: "instagram",
    name: "Instagram",
    shortLabel: "Instagram",
    tagline: "Authorized Meta Graph API & user uploads",
    accentColor: "#e1306c",
    glyph: "◎",
    allowedHosts: ["instagram.com", "www.instagram.com"],
    integrationStatus: "REQUIRES_AUTHORIZATION",
    policyNote:
      "Connects via official Meta Graph API for authorized creator/business accounts or processes user-uploaded files.",
    tools: [
      {
        id: "instagram-video",
        category: "VIDEO",
        name: "Instagram Video",
        description: "Inspect authorized account media via Meta Graph API or transcode uploaded clips.",
        supportsUrl: true,
        supportsUpload: true,
        requiresOAuth: true,
        integrationStatus: "REQUIRES_AUTHORIZATION",
        statusNote: "Requires META_APP_ID, META_APP_SECRET, and user OAuth consent."
      },
      {
        id: "instagram-image",
        category: "IMAGE",
        name: "Instagram Image",
        description: "Resize, optimize, or convert authorized images you upload or access via Meta API.",
        supportsUrl: true,
        supportsUpload: true,
        requiresOAuth: true,
        integrationStatus: "AVAILABLE",
        statusNote: "Direct image conversion supported for uploaded files."
      },
      {
        id: "instagram-transcription",
        category: "TRANSCRIPTION",
        name: "Instagram Transcription",
        description: "Transcribe permitted Reels/video files uploaded by you.",
        supportsUrl: false,
        supportsUpload: true,
        requiresOAuth: false,
        integrationStatus: "REQUIRES_AUTHORIZATION",
        statusNote: "Requires configured Speech-to-Text provider."
      }
    ]
  },
  {
    slug: "facebook",
    name: "Facebook",
    shortLabel: "Facebook",
    tagline: "Official Meta APIs & authorized media",
    accentColor: "#1877f2",
    glyph: "f",
    allowedHosts: ["facebook.com", "www.facebook.com", "m.facebook.com", "fb.watch"],
    integrationStatus: "REQUIRES_AUTHORIZATION",
    policyNote:
      "Uses official Meta Graph API permissions for pages/accounts you manage, plus direct file uploads.",
    tools: [
      {
        id: "facebook-video",
        category: "VIDEO",
        name: "Facebook Video",
        description: "Work with authorized page videos via Meta API or convert uploaded video files.",
        supportsUrl: true,
        supportsUpload: true,
        requiresOAuth: true,
        integrationStatus: "REQUIRES_AUTHORIZATION",
        statusNote: "Requires Meta App Review for page/user media permissions."
      },
      {
        id: "facebook-audio",
        category: "AUDIO",
        name: "Audio Conversion",
        description: "Extract or convert audio tracks from uploaded authorized Facebook exports.",
        supportsUrl: false,
        supportsUpload: true,
        requiresOAuth: false,
        integrationStatus: "CONNECTED",
        statusNote: "Real FFmpeg processing enabled for user-uploaded authorized media."
      },
      {
        id: "facebook-transcription",
        category: "TRANSCRIPTION",
        name: "Transcription",
        description: "Generate text transcripts from uploaded authorized video or audio.",
        supportsUrl: false,
        supportsUpload: true,
        requiresOAuth: false,
        integrationStatus: "REQUIRES_AUTHORIZATION",
        statusNote: "Requires configured STT provider."
      }
    ]
  },
  {
    slug: "tiktok",
    name: "TikTok",
    shortLabel: "TikTok",
    tagline: "Official TikTok API v2 & uploaded clips",
    accentColor: "#111111",
    glyph: "♪",
    allowedHosts: ["tiktok.com", "www.tiktok.com", "vm.tiktok.com"],
    integrationStatus: "REQUIRES_AUTHORIZATION",
    policyNote:
      "Uses official TikTok Display API v2 with user OAuth for permitted metadata and direct uploads for processing.",
    tools: [
      {
        id: "tiktok-video",
        category: "VIDEO",
        name: "TikTok Video",
        description: "Inspect authorized creator video metadata or optimize uploaded clips.",
        supportsUrl: true,
        supportsUpload: true,
        requiresOAuth: true,
        integrationStatus: "REQUIRES_AUTHORIZATION",
        statusNote: "Requires TIKTOK_CLIENT_KEY and approved Display API scopes."
      },
      {
        id: "tiktok-audio",
        category: "AUDIO",
        name: "Audio Processing",
        description: "Extract MP3/M4A/WAV audio from media files you own and upload.",
        supportsUrl: false,
        supportsUpload: true,
        requiresOAuth: false,
        integrationStatus: "CONNECTED",
        statusNote: "Real FFmpeg processing enabled for user-uploaded media."
      },
      {
        id: "tiktok-transcription",
        category: "TRANSCRIPTION",
        name: "Transcription",
        description: "Generate transcripts for uploaded permitted clips.",
        supportsUrl: false,
        supportsUpload: true,
        requiresOAuth: false,
        integrationStatus: "REQUIRES_AUTHORIZATION",
        statusNote: "Requires configured STT provider."
      }
    ]
  },
  {
    slug: "snapchat",
    name: "Snapchat",
    shortLabel: "Snapchat",
    tagline: "Your saved exports & authorized media",
    accentColor: "#ffdf36",
    glyph: "◉",
    allowedHosts: ["snapchat.com", "www.snapchat.com", "story.snapchat.com"],
    integrationStatus: "UNSUPPORTED",
    policyNote:
      "Snapchat does not offer a public URL downloader API. MediaFlow supports processing your own exported/saved files uploaded directly.",
    tools: [
      {
        id: "snapchat-video",
        category: "VIDEO",
        name: "Snapchat Video (Upload)",
        description: "Convert, compress, or prepare your own exported Snapchat video files.",
        supportsUrl: false,
        supportsUpload: true,
        requiresOAuth: false,
        integrationStatus: "CONNECTED",
        statusNote: "Direct URL scraping is intentionally unsupported; file upload processing works."
      },
      {
        id: "snapchat-image",
        category: "IMAGE",
        name: "Snapchat Image (Upload)",
        description: "Convert or optimize exported images you own.",
        supportsUrl: false,
        supportsUpload: true,
        requiresOAuth: false,
        integrationStatus: "CONNECTED",
        statusNote: "Image optimization enabled for user-uploaded files."
      },
      {
        id: "snapchat-transcription",
        category: "TRANSCRIPTION",
        name: "Transcription",
        description: "Transcribe audio from uploaded authorized Snapchat clips.",
        supportsUrl: false,
        supportsUpload: true,
        requiresOAuth: false,
        integrationStatus: "REQUIRES_AUTHORIZATION",
        statusNote: "Requires configured STT provider."
      }
    ]
  },
  {
    slug: "x-twitter",
    name: "X / Twitter",
    shortLabel: "X / Twitter",
    tagline: "Official X API v2 & authorized uploads",
    accentColor: "#111111",
    glyph: "𝕏",
    allowedHosts: ["x.com", "www.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com"],
    integrationStatus: "REQUIRES_AUTHORIZATION",
    policyNote:
      "Uses official X API v2 with authorized bearer/OAuth access for post metadata, and FFmpeg for uploaded media.",
    tools: [
      {
        id: "x-video",
        category: "VIDEO",
        name: "X Video",
        description: "Inspect permitted post metadata via X API v2 or process uploaded video files.",
        supportsUrl: true,
        supportsUpload: true,
        requiresOAuth: true,
        integrationStatus: "REQUIRES_AUTHORIZATION",
        statusNote: "Requires X_BEARER_TOKEN / paid X API v2 access tier."
      },
      {
        id: "x-audio",
        category: "AUDIO",
        name: "Audio",
        description: "Extract or normalize audio from uploaded authorized media files.",
        supportsUrl: false,
        supportsUpload: true,
        requiresOAuth: false,
        integrationStatus: "CONNECTED",
        statusNote: "Real FFmpeg processing enabled for uploaded files."
      },
      {
        id: "x-transcription",
        category: "TRANSCRIPTION",
        name: "Transcription",
        description: "Transcribe uploaded authorized clips with a configured STT service.",
        supportsUrl: false,
        supportsUpload: true,
        requiresOAuth: false,
        integrationStatus: "REQUIRES_AUTHORIZATION",
        statusNote: "Requires configured STT provider."
      }
    ]
  }
];

export const UPLOAD_ONLY_PLATFORM: PlatformDefinition = {
  slug: "upload",
  name: "Direct File Upload",
  shortLabel: "Upload",
  tagline: "Process media files you own directly with FFmpeg",
  accentColor: "#1685e8",
  glyph: "↑",
  allowedHosts: [],
  integrationStatus: "CONNECTED",
  policyNote: "Your uploaded files are stored privately, processed in isolated workers, and auto-deleted after retention expires.",
  tools: [
    {
      id: "upload-video",
      category: "VIDEO",
      name: "Video Transcode & Resize",
      description: "Convert MP4/MOV/WebM/MKV to optimized MP4 presets without upscaling beyond source dimensions.",
      supportsUrl: false,
      supportsUpload: true,
      requiresOAuth: false,
      integrationStatus: "CONNECTED",
      statusNote: "Ready when FFmpeg worker is online."
    },
    {
      id: "upload-audio",
      category: "AUDIO",
      name: "Audio Extract & Convert",
      description: "Extract MP3, M4A, or WAV audio tracks from your video or audio files.",
      supportsUrl: false,
      supportsUpload: true,
      requiresOAuth: false,
      integrationStatus: "CONNECTED",
      statusNote: "Ready when FFmpeg worker is online."
    },
    {
      id: "upload-image",
      category: "IMAGE",
      name: "Image / Frame Snapshot",
      description: "Extract a poster frame from a video or convert/optimize an uploaded image.",
      supportsUrl: false,
      supportsUpload: true,
      requiresOAuth: false,
      integrationStatus: "CONNECTED",
      statusNote: "Ready when FFmpeg worker is online."
    },
    {
      id: "upload-transcription",
      category: "TRANSCRIPTION",
      name: "Speech-to-Text Transcript",
      description: "Transcribe spoken audio into plain text, SRT, or VTT via your configured STT provider.",
      supportsUrl: false,
      supportsUpload: true,
      requiresOAuth: false,
      integrationStatus: "REQUIRES_AUTHORIZATION",
      statusNote: "Requires STT_PROVIDER (OpenAI Whisper or Deepgram API key)."
    }
  ]
};

export function getPlatformBySlug(slug: string): PlatformDefinition | undefined {
  if (slug === "upload") return UPLOAD_ONLY_PLATFORM;
  return PLATFORM_REGISTRY.find((p) => p.slug === slug);
}

export function isHostAllowedForPlatform(urlString: string, slug: PlatformSlug): boolean {
  const platform = getPlatformBySlug(slug);
  if (!platform || platform.allowedHosts.length === 0) return false;
  try {
    const host = new URL(urlString).hostname.toLowerCase();
    return platform.allowedHosts.some(
      (allowed) => host === allowed || host.endsWith(`.${allowed}`)
    );
  } catch {
    return false;
  }
}

export function extractYouTubeVideoId(urlString: string): string | null {
  try {
    const u = new URL(urlString);
    const host = u.hostname.toLowerCase();
    if (host === "youtu.be") {
      const id = u.pathname.replace(/^\//, "").split("/")[0];
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host.endsWith("youtube.com")) {
      const v = u.searchParams.get("v");
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) return v;
      const parts = u.pathname.split("/").filter(Boolean);
      if ((parts[0] === "shorts" || parts[0] === "embed" || parts[0] === "live") && parts[1]) {
        return /^[A-Za-z0-9_-]{11}$/.test(parts[1]) ? parts[1] : null;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, i);
  return `${val.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds || !Number.isFinite(seconds) || seconds < 0) return "—";
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

export const INTEGRATION_STATUS_LABELS: Record<IntegrationStatus, string> = {
  CONNECTED: "Connected",
  AVAILABLE: "Available",
  TEMPORARILY_UNAVAILABLE: "Temporarily unavailable",
  REQUIRES_AUTHORIZATION: "Requires authorization",
  UNSUPPORTED: "Unsupported"
};

export const QUEUE_NAMES = {
  MEDIA_PROCESSING: "media-processing",
  CLEANUP: "media-cleanup",
  DEAD_LETTER: "media-dead-letter"
} as const;

export const REDIS_CHANNELS = {
  JOB_PROGRESS: "mediaflow:job-progress"
} as const;

export const ERROR_CODES = {
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  VALIDATION_ERROR: "VALIDATION_ERROR",
  CONFLICT: "CONFLICT",
  QUOTA_EXCEEDED: "QUOTA_EXCEEDED",
  RATE_LIMITED: "RATE_LIMITED",
  UNSUPPORTED_INTEGRATION: "UNSUPPORTED_INTEGRATION",
  INTEGRATION_UNAVAILABLE: "INTEGRATION_UNAVAILABLE",
  INTERNAL_ERROR: "INTERNAL_ERROR"
} as const;
