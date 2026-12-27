import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  hashPassword,
  sha256Hex,
  timingSafeEqualHex,
  verifyPassword,
  verifyRazorpayHmac
} from "./crypto.js";

describe("crypto utilities", () => {
  it("hashes and verifies passwords with Argon2id", async () => {
    const hash = await hashPassword("MediaFlowStrong!2026");
    expect(hash).toContain("$argon2id$");
    expect(await verifyPassword(hash, "MediaFlowStrong!2026")).toBe(true);
    expect(await verifyPassword(hash, "WrongPassword")).toBe(false);
  });

  it("verifies Razorpay HMAC-SHA256 webhook signatures securely", () => {
    const secret = "test_webhook_secret_key";
    const payload = "order_123|pay_456";
    const sig = crypto.createHmac("sha256", secret).update(payload).digest("hex");
    expect(verifyRazorpayHmac(payload, sig, secret)).toBe(true);
    expect(verifyRazorpayHmac(payload, "0".repeat(sig.length), secret)).toBe(false);
  });

  it("sha256Hex and timingSafeEqualHex work consistently", () => {
    const a = sha256Hex("refresh-token-value");
    const b = sha256Hex("refresh-token-value");
    expect(timingSafeEqualHex(a, b)).toBe(true);
    expect(timingSafeEqualHex(a, sha256Hex("other"))).toBe(false);
  });
});
