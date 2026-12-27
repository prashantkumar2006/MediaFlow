import fp from "fastify-plugin";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { UserRole } from "@mediaflow/types";
import { verifyAccessToken } from "../lib/crypto.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";

export interface AuthenticatedContext {
  userId: string;
  email: string;
  role: UserRole;
  sessionId: string;
}

declare module "fastify" {
  interface FastifyRequest {
    auth?: AuthenticatedContext;
  }
  interface FastifyInstance {
    authenticate: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    optionalAuth: (req: FastifyRequest) => Promise<void>;
    requireRole: (roles: UserRole[]) => (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export const ACCESS_COOKIE = "mf_access";
export const REFRESH_COOKIE = "mf_refresh";

function extractToken(req: FastifyRequest): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith("Bearer ")) {
    return header.slice(7).trim();
  }
  const cookieToken = req.cookies?.[ACCESS_COOKIE];
  return cookieToken ?? null;
}

async function authPluginFn(fastify: FastifyInstance) {
  fastify.decorate("optionalAuth", async (req: FastifyRequest) => {
    const token = extractToken(req);
    if (!token) return;
    try {
      const payload = await verifyAccessToken(token);
      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: { id: true, email: true, isSuspended: true, deletedAt: true, role: { select: { name: true } } }
      });
      if (!user || user.deletedAt || user.isSuspended) return;
      req.auth = {
        userId: user.id,
        email: user.email,
        role: user.role.name as UserRole,
        sessionId: payload.sid
      };
    } catch {
      // Ignore invalid token for optional auth
    }
  });

  fastify.decorate("authenticate", async (req: FastifyRequest, _reply: FastifyReply) => {
    const token = extractToken(req);
    if (!token) {
      throw AppError.unauthorized("Missing authentication token.");
    }
    let payload;
    try {
      payload = await verifyAccessToken(token);
    } catch {
      throw AppError.unauthorized("Invalid or expired access token.");
    }

    const session = await prisma.userSession.findUnique({
      where: { id: payload.sid },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            isSuspended: true,
            deletedAt: true,
            role: { select: { name: true } }
          }
        }
      }
    });

    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw AppError.unauthorized("Session has expired or been revoked.");
    }
    if (!session.user || session.user.deletedAt) {
      throw AppError.unauthorized("Account no longer exists.");
    }
    if (session.user.isSuspended) {
      throw AppError.forbidden("Account is suspended. Contact support for assistance.");
    }

    req.auth = {
      userId: session.user.id,
      email: session.user.email,
      role: session.user.role.name as UserRole,
      sessionId: session.id
    };
  });

  fastify.decorate("requireRole", (roles: UserRole[]) => {
    return async (req: FastifyRequest, reply: FastifyReply) => {
      await fastify.authenticate(req, reply);
      if (!req.auth || !roles.includes(req.auth.role)) {
        throw AppError.forbidden("Administrator privileges required.");
      }
    };
  });
}

export const authPlugin = fp(authPluginFn, { name: "mediaflow-auth" });
