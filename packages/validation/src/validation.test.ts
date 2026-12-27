import { describe, expect, it } from "vitest";
import {
  createJobSchema,
  isSafePublicHttpsUrl,
  passwordSchema,
  presignUploadSchema,
  registerSchema
} from "./index.js";

describe("isSafePublicHttpsUrl", () => {
  it("allows valid public https URLs", () => {
    expect(isSafePublicHttpsUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(true);
    expect(isSafePublicHttpsUrl("https://x.com/user/status/123456789")).toBe(true);
  });

  it("blocks SSRF and dangerous schemes", () => {
    expect(isSafePublicHttpsUrl("javascript:alert(1)")).toBe(false);
    expect(isSafePublicHttpsUrl("file:///etc/passwd")).toBe(false);
    expect(isSafePublicHttpsUrl("http://localhost:4000/admin")).toBe(false);
    expect(isSafePublicHttpsUrl("http://127.0.0.1/internal")).toBe(false);
    expect(isSafePublicHttpsUrl("http://169.254.169.254/latest/meta-data/")).toBe(false);
    expect(isSafePublicHttpsUrl("http://10.0.0.5/secret")).toBe(false);
    expect(isSafePublicHttpsUrl("http://192.168.1.1/")).toBe(false);
    expect(isSafePublicHttpsUrl("https://user:pass@example.com/file")).toBe(false);
  });
});

describe("passwordSchema", () => {
  it("accepts strong password and rejects weak ones", () => {
    expect(passwordSchema.safeParse("StrongPass123").success).toBe(true);
    expect(passwordSchema.safeParse("weak").success).toBe(false);
    expect(passwordSchema.safeParse("alllowercase123").success).toBe(false);
  });
});

describe("registerSchema", () => {
  it("requires explicit terms and DPDP consent", () => {
    const res = registerSchema.safeParse({
      fullName: "Asha Rao",
      email: "asha@example.com",
      password: "StrongPassword9",
      acceptTerms: true,
      consentDataProcessing: false
    });
    expect(res.success).toBe(false);
  });
});

describe("createJobSchema & presignUploadSchema", () => {
  it("requires rightsAttested true", () => {
    const res = createJobSchema.safeParse({
      platform: "youtube",
      toolCategory: "IMAGE",
      sourceType: "URL",
      sourceUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      selectedOptionId: "thumb_maxres",
      rightsAttested: false
    });
    expect(res.success).toBe(false);
  });

  it("blocks path traversal in upload filename and unsupported MIME", () => {
    expect(
      presignUploadSchema.safeParse({
        fileName: "../secret.mp4",
        mimeType: "video/mp4",
        sizeBytes: 1024
      }).success
    ).toBe(false);
    expect(
      presignUploadSchema.safeParse({
        fileName: "script.exe",
        mimeType: "application/x-msdownload",
        sizeBytes: 1024
      }).success
    ).toBe(false);
  });
});
