import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  APP_ENV: z.enum(["local", "staging", "production"]).default("local"),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  API_HOST: z.string().default("0.0.0.0"),
  WEB_ORIGIN: z.string().url().default("http://localhost:3000"),
  CORS_ALLOWED_ORIGINS: z.string().default("http://localhost:3000,capacitor://localhost,https://localhost"),

  DATABASE_URL: z.string().min(1),
  REDIS_URL: z
    .string()
    .optional()
    .transform((v) => (v && v.trim() !== "" ? v.trim() : undefined)),

  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).default(900),
  JWT_REFRESH_TTL_SECONDS: z.coerce.number().int().min(3600).default(604800),
  COOKIE_SECRET: z.string().min(16),
  COOKIE_DOMAIN: z.string().optional(),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === "" ? undefined : v === "true")),

  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_CALLBACK_URL: z.string().optional(),

  EMAIL_PROVIDER: z.enum(["console", "resend", "smtp"]).default("console"),
  EMAIL_FROM: z.string().default("MediaFlow <noreply@mediaflow.example>"),
  RESEND_API_KEY: z.string().optional(),

  STORAGE_PROVIDER: z.enum(["s3", "r2"]).default("s3"),
  STORAGE_BUCKET: z.string().default("mediaflow-private"),
  STORAGE_REGION: z.string().default("auto"),
  STORAGE_ENDPOINT: z.string().optional(),
  STORAGE_PUBLIC_ENDPOINT: z.string().optional(),
  STORAGE_ACCESS_KEY_ID: z.string().default(""),
  STORAGE_SECRET_ACCESS_KEY: z.string().default(""),
  STORAGE_FORCE_PATH_STYLE: z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === "" ? undefined : v === "true")),
  STORAGE_SIGNED_UPLOAD_TTL_SECONDS: z.coerce.number().int().min(60).default(900),
  STORAGE_SIGNED_DOWNLOAD_TTL_SECONDS: z.coerce.number().int().min(60).default(600),
  MEDIA_RETENTION_HOURS: z.coerce.number().int().min(1).default(24),

  MAX_UPLOAD_SIZE_MB: z.coerce.number().int().min(1).default(500),
  JOB_TIMEOUT_SECONDS: z.coerce.number().int().min(30).default(600),
  JOB_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(5).default(3),

  STT_PROVIDER: z.enum(["disabled", "openai_whisper", "deepgram"]).default("disabled"),
  OPENAI_API_KEY: z.string().optional(),
  DEEPGRAM_API_KEY: z.string().optional(),

  YOUTUBE_API_KEY: z.string().optional(),
  YOUTUBE_OAUTH_CLIENT_ID: z.string().optional(),
  YOUTUBE_OAUTH_CLIENT_SECRET: z.string().optional(),
  META_APP_ID: z.string().optional(),
  META_APP_SECRET: z.string().optional(),
  META_GRAPH_API_VERSION: z.string().default("v21.0"),
  TIKTOK_CLIENT_KEY: z.string().optional(),
  TIKTOK_CLIENT_SECRET: z.string().optional(),
  SNAPCHAT_CLIENT_ID: z.string().optional(),
  SNAPCHAT_CLIENT_SECRET: z.string().optional(),
  X_BEARER_TOKEN: z.string().optional(),

  RAZORPAY_KEY_ID: z.string().optional(),
  RAZORPAY_KEY_SECRET: z.string().optional(),
  RAZORPAY_WEBHOOK_SECRET: z.string().optional(),

  GOOGLE_PLAY_PACKAGE_NAME: z.string().default("com.mediaflow.app"),
  GOOGLE_PLAY_SERVICE_ACCOUNT_JSON_BASE64: z.string().optional(),

  SENTRY_DSN: z.string().optional()
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | null = null;

export function getEnv(): Env {
  if (cachedEnv) return cachedEnv;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${formatted}`);
  }
  if (parsed.data.NODE_ENV === "production") {
    if (
      parsed.data.JWT_ACCESS_SECRET.startsWith("CHANGE_ME") ||
      parsed.data.JWT_REFRESH_SECRET.startsWith("CHANGE_ME")
    ) {
      throw new Error("Refusing to start in production with placeholder JWT secrets.");
    }
  }
  cachedEnv = parsed.data;
  return cachedEnv;
}
