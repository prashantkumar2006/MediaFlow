import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema
} from "@mediaflow/validation";
import { prisma } from "../../lib/prisma.js";
import { getEnv } from "../../config/env.js";
import { AppError } from "../../lib/errors.js";
import {
  generateOpaqueToken,
  hashPassword,
  sha256Hex,
  signAccessToken,
  verifyPassword
} from "../../lib/crypto.js";
import { sendEmail } from "../../lib/email.js";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "../../plugins/auth.js";
import { resolveUserEntitlement } from "../subscriptions/entitlement.service.js";
import type { UserRole } from "@mediaflow/types";

const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MINUTES = 15;

function cookieSecurityOptions() {
  const env = getEnv();
  const secure = env.COOKIE_SECURE ?? env.NODE_ENV === "production";
  // Cross-site HTTPS deployments (e.g. *.vercel.app talking to *.onrender.com) require SameSite=None; Secure
  const sameSite: "none" | "lax" = secure ? "none" : "lax";
  return {
    httpOnly: true,
    secure,
    sameSite,
    path: "/",
    domain: env.COOKIE_DOMAIN && env.COOKIE_DOMAIN !== "localhost" ? env.COOKIE_DOMAIN : undefined
  };
}

function setAuthCookies(reply: FastifyReply, accessToken: string, refreshToken: string) {
  const env = getEnv();
  const base = cookieSecurityOptions();
  reply.setCookie(ACCESS_COOKIE, accessToken, { ...base, maxAge: env.JWT_ACCESS_TTL_SECONDS });
  reply.setCookie(REFRESH_COOKIE, refreshToken, { ...base, maxAge: env.JWT_REFRESH_TTL_SECONDS });
}

function clearAuthCookies(reply: FastifyReply) {
  const opts = cookieSecurityOptions();
  reply.clearCookie(ACCESS_COOKIE, opts);
  reply.clearCookie(REFRESH_COOKIE, opts);
}

async function createSessionAndTokens(
  user: { id: string; email: string; role: { name: string } },
  req: FastifyRequest,
  reply: FastifyReply
) {
  const env = getEnv();
  const refreshToken = generateOpaqueToken(48);
  const expiresAt = new Date(Date.now() + env.JWT_REFRESH_TTL_SECONDS * 1000);
  const session = await prisma.userSession.create({
    data: {
      userId: user.id,
      refreshTokenHash: sha256Hex(refreshToken),
      ipAddress: req.ip,
      userAgent: req.headers["user-agent"]?.slice(0, 300),
      expiresAt
    }
  });
  const accessToken = await signAccessToken({
    sub: user.id,
    email: user.email,
    role: user.role.name as UserRole,
    sid: session.id
  });
  setAuthCookies(reply, accessToken, refreshToken);
  return { accessToken, sessionId: session.id, expiresAt };
}

export async function authRoutes(fastify: FastifyInstance) {
  fastify.post(
    "/register",
    { config: { rateLimit: { max: 10, timeWindow: "15 minutes" } } },
    async (req, reply) => {
      const data = registerSchema.parse(req.body);
      const existing = await prisma.user.findUnique({ where: { email: data.email } });
      if (existing) {
        throw AppError.conflict("An account with this email already exists.");
      }
      const userRole = await prisma.role.findUnique({ where: { name: "USER" } });
      if (!userRole) {
        throw AppError.unavailable("Database roles are not seeded. Run prisma seed.");
      }

      const passwordHash = await hashPassword(data.password);
      const user = await prisma.user.create({
        data: {
          email: data.email,
          passwordHash,
          roleId: userRole.id,
          consentDataProcessing: data.consentDataProcessing,
          consentAcceptedAt: new Date(),
          profile: {
            create: { fullName: data.fullName }
          }
        },
        include: { role: true, profile: true }
      });

      const verifyToken = generateOpaqueToken(32);
      await prisma.emailVerificationToken.create({
        data: {
          userId: user.id,
          tokenHash: sha256Hex(verifyToken),
          expiresAt: new Date(Date.now() + 24 * 3600 * 1000)
        }
      });

      const env = getEnv();
      const verifyUrl = `${env.WEB_ORIGIN}/auth/login?verify=${encodeURIComponent(verifyToken)}`;
      await sendEmail({
        to: user.email,
        subject: "Verify your MediaFlow account",
        text: `Welcome to MediaFlow! Verify your email: ${verifyUrl}`,
        html: `<p>Welcome to <strong>MediaFlow</strong>!</p><p><a href="${verifyUrl}">Verify your email address</a></p>`
      }).catch((err) => req.log.warn({ err }, "Verification email send failed"));

      await prisma.auditLog.create({
        data: {
          actorId: user.id,
          action: "AUTH_REGISTER",
          resource: "users",
          resourceId: user.id,
          ipAddress: req.ip,
          userAgent: req.headers["user-agent"]?.slice(0, 200)
        }
      });

      await createSessionAndTokens(user, req, reply);
      return reply.status(201).send({
        user: {
          id: user.id,
          email: user.email,
          fullName: user.profile?.fullName ?? data.fullName,
          role: user.role.name,
          emailVerified: false,
          planTier: "FREE",
          createdAt: user.createdAt.toISOString()
        }
      });
    }
  );

  fastify.post(
    "/login",
    { config: { rateLimit: { max: 15, timeWindow: "15 minutes" } } },
    async (req, reply) => {
      const data = loginSchema.parse(req.body);
      const user = await prisma.user.findUnique({
        where: { email: data.email },
        include: { role: true, profile: true }
      });

      if (!user || user.deletedAt || !user.passwordHash) {
        throw AppError.unauthorized("Invalid email or password.");
      }
      if (user.isSuspended) {
        throw AppError.forbidden(user.suspensionReason || "Your account is suspended.");
      }
      if (user.lockedUntil && user.lockedUntil > new Date()) {
        throw AppError.forbidden("Too many failed attempts. Please try again later.");
      }

      const valid = await verifyPassword(user.passwordHash, data.password);
      if (!valid) {
        const nextAttempts = user.failedLoginAttempts + 1;
        await prisma.user.update({
          where: { id: user.id },
          data: {
            failedLoginAttempts: nextAttempts,
            lockedUntil:
              nextAttempts >= MAX_FAILED_LOGINS
                ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000)
                : null
          }
        });
        throw AppError.unauthorized("Invalid email or password.");
      }

      await prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() }
      });

      await createSessionAndTokens(user, req, reply);
      const entitlement = await resolveUserEntitlement(user.id);

      await prisma.auditLog.create({
        data: {
          actorId: user.id,
          action: "AUTH_LOGIN",
          resource: "users",
          resourceId: user.id,
          ipAddress: req.ip
        }
      });

      return {
        user: {
          id: user.id,
          email: user.email,
          fullName: user.profile?.fullName ?? user.email,
          role: user.role.name,
          emailVerified: Boolean(user.emailVerifiedAt),
          avatarUrl: user.profile?.avatarUrl ?? null,
          planTier: entitlement.tier,
          createdAt: user.createdAt.toISOString()
        }
      };
    }
  );

  fastify.post("/refresh", async (req, reply) => {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE];
    if (!rawRefresh) {
      throw AppError.unauthorized("No refresh session found.");
    }
    const hash = sha256Hex(rawRefresh);
    const session = await prisma.userSession.findUnique({
      where: { refreshTokenHash: hash },
      include: { user: { include: { role: true, profile: true } } }
    });

    if (!session || session.revokedAt || session.expiresAt < new Date() || !session.user) {
      clearAuthCookies(reply);
      throw AppError.unauthorized("Session expired. Please sign in again.");
    }
    if (session.user.deletedAt || session.user.isSuspended) {
      clearAuthCookies(reply);
      throw AppError.forbidden("Account unavailable.");
    }

    // Rotate refresh token
    await prisma.userSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() }
    });
    await createSessionAndTokens(session.user, req, reply);
    return { ok: true };
  });

  fastify.post("/logout", async (req, reply) => {
    const rawRefresh = req.cookies?.[REFRESH_COOKIE];
    if (rawRefresh) {
      await prisma.userSession.updateMany({
        where: { refreshTokenHash: sha256Hex(rawRefresh), revokedAt: null },
        data: { revokedAt: new Date() }
      });
    }
    clearAuthCookies(reply);
    return { ok: true };
  });

  fastify.post("/verify-email", async (req) => {
    const token = (req.body as { token?: string })?.token;
    if (!token || token.length < 20) {
      throw AppError.badRequest("Invalid verification token.");
    }
    const record = await prisma.emailVerificationToken.findUnique({
      where: { tokenHash: sha256Hex(token) }
    });
    if (!record || record.usedAt || record.expiresAt < new Date()) {
      throw AppError.badRequest("Verification token is invalid or expired.");
    }
    await prisma.$transaction([
      prisma.emailVerificationToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() }
      }),
      prisma.user.update({
        where: { id: record.userId },
        data: { emailVerifiedAt: new Date() }
      })
    ]);
    return { verified: true };
  });

  fastify.post(
    "/forgot-password",
    { config: { rateLimit: { max: 5, timeWindow: "15 minutes" } } },
    async (req) => {
      const { email } = forgotPasswordSchema.parse(req.body);
      const user = await prisma.user.findUnique({ where: { email } });
      // Always return success message to prevent account enumeration
      if (user && !user.deletedAt) {
        const token = generateOpaqueToken(32);
        await prisma.passwordResetToken.create({
          data: {
            userId: user.id,
            tokenHash: sha256Hex(token),
            expiresAt: new Date(Date.now() + 60 * 60 * 1000)
          }
        });
        const env = getEnv();
        const resetUrl = `${env.WEB_ORIGIN}/auth/forgot-password?token=${encodeURIComponent(token)}`;
        await sendEmail({
          to: user.email,
          subject: "Reset your MediaFlow password",
          text: `Reset your password within 1 hour: ${resetUrl}`,
          html: `<p>Click the link below to reset your MediaFlow password (valid for 1 hour):</p><p><a href="${resetUrl}">Reset Password</a></p>`
        }).catch((err) => req.log.warn({ err }, "Password reset email failed"));
      }
      return {
        message: "If an account exists for that email, a password reset link has been sent."
      };
    }
  );

  fastify.post(
    "/reset-password",
    { config: { rateLimit: { max: 10, timeWindow: "15 minutes" } } },
    async (req) => {
      const data = resetPasswordSchema.parse(req.body);
      const record = await prisma.passwordResetToken.findUnique({
        where: { tokenHash: sha256Hex(data.token) }
      });
      if (!record || record.usedAt || record.expiresAt < new Date()) {
        throw AppError.badRequest("Reset link is invalid or has expired.");
      }
      const passwordHash = await hashPassword(data.password);
      await prisma.$transaction([
        prisma.passwordResetToken.update({
          where: { id: record.id },
          data: { usedAt: new Date() }
        }),
        prisma.user.update({
          where: { id: record.userId },
          data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null }
        }),
        prisma.userSession.updateMany({
          where: { userId: record.userId, revokedAt: null },
          data: { revokedAt: new Date() }
        })
      ]);
      return { reset: true };
    }
  );

  fastify.get("/me", { preHandler: [fastify.authenticate] }, async (req) => {
    const user = await prisma.user.findUnique({
      where: { id: req.auth!.userId },
      include: { role: true, profile: true }
    });
    if (!user) throw AppError.notFound("User not found.");
    const entitlement = await resolveUserEntitlement(user.id);
    return {
      user: {
        id: user.id,
        email: user.email,
        fullName: user.profile?.fullName ?? user.email,
        bio: user.profile?.bio ?? "",
        locale: user.profile?.locale ?? "en-IN",
        themePreference: user.profile?.themePreference ?? "system",
        marketingOptIn: user.profile?.marketingOptIn ?? false,
        role: user.role.name,
        emailVerified: Boolean(user.emailVerifiedAt),
        avatarUrl: user.profile?.avatarUrl ?? null,
        planTier: entitlement.tier,
        createdAt: user.createdAt.toISOString()
      }
    };
  });

  fastify.get("/sessions", { preHandler: [fastify.authenticate] }, async (req) => {
    const sessions = await prisma.userSession.findMany({
      where: { userId: req.auth!.userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, userAgent: true, ipAddress: true, createdAt: true, expiresAt: true },
      orderBy: { createdAt: "desc" }
    });
    return {
      items: sessions.map((s) => ({
        ...s,
        current: s.id === req.auth!.sessionId
      }))
    };
  });

  fastify.delete("/sessions/:id", { preHandler: [fastify.authenticate] }, async (req) => {
    const { id } = req.params as { id: string };
    const updated = await prisma.userSession.updateMany({
      where: { id, userId: req.auth!.userId, revokedAt: null },
      data: { revokedAt: new Date() }
    });
    if (updated.count === 0) throw AppError.notFound("Session not found.");
    return { revoked: true };
  });

  fastify.get("/providers", async () => {
    const env = getEnv();
    return {
      emailPassword: true,
      googleEnabled: Boolean(
        env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_CALLBACK_URL
      )
    };
  });

  fastify.get("/google", async (_req, reply) => {
    const env = getEnv();
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_CALLBACK_URL) {
      return reply.redirect(`${env.WEB_ORIGIN}/auth/login?error=google_not_configured`);
    }
    const state = generateOpaqueToken(24);
    const params = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: env.GOOGLE_CALLBACK_URL,
      response_type: "code",
      scope: "openid email profile",
      state,
      access_type: "online"
    });
    reply.setCookie("mf_oauth_state", state, {
      ...cookieSecurityOptions(),
      maxAge: 300
    });
    return reply.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  });

  fastify.get("/google/callback", async (req, reply) => {
    const env = getEnv();
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET || !env.GOOGLE_CALLBACK_URL) {
      throw AppError.unavailable("Google OAuth is not configured.");
    }
    const { code, state } = req.query as { code?: string; state?: string };
    const expectedState = req.cookies?.mf_oauth_state;
    reply.clearCookie("mf_oauth_state", { path: "/" });
    if (!code || !state || !expectedState || state !== expectedState) {
      return reply.redirect(`${env.WEB_ORIGIN}/auth/login?error=oauth_state_invalid`);
    }

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: env.GOOGLE_CALLBACK_URL,
        grant_type: "authorization_code"
      }).toString()
    });

    if (!tokenRes.ok) {
      return reply.redirect(`${env.WEB_ORIGIN}/auth/login?error=oauth_token_exchange_failed`);
    }

    const tokens = (await tokenRes.json()) as { access_token?: string };
    if (!tokens.access_token) {
      return reply.redirect(`${env.WEB_ORIGIN}/auth/login?error=oauth_missing_token`);
    }

    const profileRes = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: `Bearer ${tokens.access_token}` }
    });
    if (!profileRes.ok) {
      return reply.redirect(`${env.WEB_ORIGIN}/auth/login?error=oauth_profile_failed`);
    }

    const profile = (await profileRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!profile.sub || !profile.email || !profile.email_verified) {
      return reply.redirect(`${env.WEB_ORIGIN}/auth/login?error=oauth_email_unverified`);
    }

    const email = profile.email.toLowerCase();
    let user = await prisma.user.findFirst({
      where: { OR: [{ googleId: profile.sub }, { email }] },
      include: { role: true, profile: true }
    });

    if (!user) {
      const userRole = await prisma.role.findUnique({ where: { name: "USER" } });
      if (!userRole) throw AppError.unavailable("Roles are not seeded.");
      user = await prisma.user.create({
        data: {
          email,
          googleId: profile.sub,
          roleId: userRole.id,
          emailVerifiedAt: new Date(),
          consentDataProcessing: true,
          consentAcceptedAt: new Date(),
          profile: {
            create: {
              fullName: profile.name || email.split("@")[0],
              avatarUrl: profile.picture || null
            }
          }
        },
        include: { role: true, profile: true }
      });
    } else if (!user.googleId) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: { googleId: profile.sub, emailVerifiedAt: user.emailVerifiedAt ?? new Date() },
        include: { role: true, profile: true }
      });
    }

    if (user.deletedAt || user.isSuspended) {
      return reply.redirect(`${env.WEB_ORIGIN}/auth/login?error=account_suspended`);
    }

    await createSessionAndTokens(user, req, reply);
    return reply.redirect(`${env.WEB_ORIGIN}/dashboard`);
  });
}
