import crypto from "node:crypto";
import argon2 from "argon2";
import { SignJWT, jwtVerify } from "jose";
import type { UserRole } from "@mediaflow/types";
import { getEnv } from "../config/env.js";

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1
  });
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

export function generateOpaqueToken(bytes = 48): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyRazorpayHmac(
  payload: string,
  signature: string,
  secret: string
): boolean {
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  return timingSafeEqualHex(expected, signature);
}

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  sid: string;
}

export async function signAccessToken(payload: AccessTokenPayload): Promise<string> {
  const env = getEnv();
  const key = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
  return new SignJWT({
    email: payload.email,
    role: payload.role,
    sid: payload.sid
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setIssuer("mediaflow-api")
    .setAudience("mediaflow-web")
    .setExpirationTime(`${env.JWT_ACCESS_TTL_SECONDS}s`)
    .sign(key);
}

export async function verifyAccessToken(token: string): Promise<AccessTokenPayload> {
  const env = getEnv();
  const key = new TextEncoder().encode(env.JWT_ACCESS_SECRET);
  const { payload } = await jwtVerify(token, key, {
    issuer: "mediaflow-api",
    audience: "mediaflow-web"
  });
  return {
    sub: String(payload.sub),
    email: String(payload.email),
    role: payload.role as UserRole,
    sid: String(payload.sid)
  };
}
