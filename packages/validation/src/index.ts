import { z } from "zod";

export const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /\.localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^169\.254\./,
  /^0\./,
  /^::1$/,
  /^\[?fe80:/i,
  /^\[?fc00:/i,
  /^\[?fd/i,
  /\.internal$/i,
  /\.local$/i
];

export function isSafePublicHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    if (parsed.username || parsed.password) {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (!host || !host.includes(".")) {
      return false;
    }
    if (PRIVATE_HOST_PATTERNS.some((pattern) => pattern.test(host))) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export const platformSlugSchema = z.enum([
  "youtube",
  "instagram",
  "facebook",
  "tiktok",
  "snapchat",
  "x-twitter",
  "upload"
]);

export const toolCategorySchema = z.enum(["VIDEO", "AUDIO", "IMAGE", "TRANSCRIPTION"]);

export const safeMediaUrlSchema = z
  .string()
  .trim()
  .min(10, "Please enter a full media URL.")
  .max(2048, "URL is too long.")
  .url("Please enter a valid URL starting with https://.")
  .refine(
    (value) => value.startsWith("https://") || value.startsWith("http://"),
    "Only HTTP/HTTPS URLs are permitted."
  )
  .refine(
    isSafePublicHttpsUrl,
    "Local, private-network, or credentialed URLs are blocked for security."
  );

export const passwordSchema = z
  .string()
  .min(10, "Password must be at least 10 characters.")
  .max(128, "Password must be 128 characters or fewer.")
  .regex(/[A-Z]/, "Include at least one uppercase letter.")
  .regex(/[a-z]/, "Include at least one lowercase letter.")
  .regex(/[0-9]/, "Include at least one number.");

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required.").max(100),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: passwordSchema,
  acceptTerms: z.literal(true, {
    errorMap: () => ({ message: "You must accept the Terms and Privacy Policy." })
  }),
  consentDataProcessing: z.literal(true, {
    errorMap: () => ({
      message: "Consent to media and account data processing is required."
    })
  })
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(1, "Password is required.").max(128)
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address.")
});

export const resetPasswordSchema = z.object({
  token: z.string().min(32).max(256),
  password: passwordSchema
});

export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100).optional(),
  bio: z.string().trim().max(300).optional(),
  locale: z.string().trim().min(2).max(16).optional(),
  themePreference: z.enum(["system", "light", "dark"]).optional(),
  marketingOptIn: z.boolean().optional()
});

export const inspectMediaSchema = z
  .object({
    platform: platformSlugSchema,
    toolCategory: toolCategorySchema,
    sourceType: z.enum(["URL", "UPLOAD"]),
    sourceUrl: safeMediaUrlSchema.optional(),
    mediaFileId: z.string().uuid().optional()
  })
  .superRefine((data, ctx) => {
    if (data.sourceType === "URL" && !data.sourceUrl) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sourceUrl"],
        message: "A valid media URL is required."
      });
    }
    if (data.sourceType === "UPLOAD" && !data.mediaFileId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["mediaFileId"],
        message: "An uploaded file reference is required."
      });
    }
  });

export const allowedUploadMimeTypes = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-matroska",
  "audio/mpeg",
  "audio/mp4",
  "audio/wav",
  "audio/ogg",
  "audio/flac",
  "image/jpeg",
  "image/png",
  "image/webp"
] as const;

export const presignUploadSchema = z.object({
  fileName: z
    .string()
    .trim()
    .min(1)
    .max(180)
    .regex(/^[^/\\]+$/, "Invalid filename."),
  mimeType: z.enum(allowedUploadMimeTypes),
  sizeBytes: z.number().int().positive().max(2 * 1024 * 1024 * 1024)
});

export const createJobSchema = z
  .object({
    platform: platformSlugSchema,
    toolCategory: toolCategorySchema,
    sourceType: z.enum(["URL", "UPLOAD"]),
    sourceUrl: safeMediaUrlSchema.optional(),
    mediaFileId: z.string().uuid().optional(),
    selectedOptionId: z.string().trim().min(1).max(80),
    language: z.string().trim().min(2).max(16).optional(),
    rightsAttested: z.literal(true, {
      errorMap: () => ({
        message: "Confirm that you own or have permission to process this media."
      })
    })
  })
  .superRefine((data, ctx) => {
    if (data.sourceType === "URL" && !data.sourceUrl) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["sourceUrl"],
        message: "Media URL is required for URL processing."
      });
    }
    if (data.sourceType === "UPLOAD" && !data.mediaFileId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["mediaFileId"],
        message: "Uploaded mediaFileId is required for file processing."
      });
    }
  });

export const supportTicketSchema = z.object({
  subject: z.string().trim().min(4).max(140),
  category: z.enum([
    "TECHNICAL",
    "BILLING",
    "ACCOUNT",
    "COPYRIGHT_DMCA",
    "API_ACCESS",
    "OTHER"
  ]),
  message: z.string().trim().min(15).max(3000),
  contactEmail: z.string().trim().toLowerCase().email().optional()
});

export const checkoutSchema = z.object({
  planTier: z.enum(["PRO", "PREMIUM"]),
  interval: z.enum(["MONTHLY", "YEARLY"]),
  provider: z.enum(["RAZORPAY", "GOOGLE_PLAY"]).default("RAZORPAY")
});

export const verifyRazorpaySchema = z.object({
  razorpayOrderId: z.string().min(4).max(100),
  razorpayPaymentId: z.string().min(4).max(100),
  razorpaySignature: z.string().min(16).max(256)
});

export const verifyGooglePlaySchema = z.object({
  productId: z.string().min(2).max(120),
  purchaseToken: z.string().min(10).max(2048)
});

export const adminUpdateUserSchema = z.object({
  role: z.enum(["USER", "SUPPORT", "ADMIN", "SUPER_ADMIN"]).optional(),
  isSuspended: z.boolean().optional(),
  suspensionReason: z.string().trim().max(300).optional().nullable()
});

export const adminUpdatePlanSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().min(4).max(300).optional(),
  priceInrMonthly: z.number().int().min(0).optional(),
  priceInrYearly: z.number().int().min(0).optional(),
  dailyJobLimit: z.number().int().min(1).max(100000).optional(),
  maxUploadSizeMb: z.number().int().min(5).max(5120).optional(),
  storageQuotaMb: z.number().int().min(50).max(1024000).optional(),
  queuePriority: z.number().int().min(1).max(10).optional(),
  retentionHours: z.number().int().min(1).max(720).optional(),
  features: z.array(z.string().trim().min(2).max(120)).optional(),
  isActive: z.boolean().optional()
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20)
});

export const adminAnnouncementSchema = z.object({
  title: z.string().trim().min(3).max(120),
  message: z.string().trim().min(5).max(600),
  severity: z.enum(["INFO", "WARNING", "CRITICAL"]).default("INFO"),
  active: z.boolean().default(true)
});
