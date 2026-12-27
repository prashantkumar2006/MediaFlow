import { describe, expect, it, beforeAll } from "vitest";
import { buildApp } from "./app.js";

describe("MediaFlow API integration smoke tests", () => {
  beforeAll(() => {
    process.env.NODE_ENV = "test";
    process.env.APP_ENV = "local";
    process.env.DATABASE_URL = "postgresql://mediaflow:test@localhost:5432/mediaflow";
    process.env.JWT_ACCESS_SECRET = "a".repeat(64);
    process.env.JWT_REFRESH_SECRET = "b".repeat(64);
    process.env.COOKIE_SECRET = "c".repeat(32);
  });

  it("GET /health returns 200 ok", async () => {
    const app = await buildApp();
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe("ok");
    expect(body.service).toBe("mediaflow-api");
    await app.close();
  });

  it("GET /api/v1/platforms returns all 6 platforms plus upload", async () => {
    const app = await buildApp();
    const res = await app.inject({ method: "GET", url: "/api/v1/platforms" });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.items.length).toBeGreaterThanOrEqual(7);
    await app.close();
  });

  it("GET /api/v1/admin/overview rejects unauthenticated requests with 401", async () => {
    const app = await buildApp();
    const res = await app.inject({ method: "GET", url: "/api/v1/admin/overview" });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it("POST /api/v1/media/inspect blocks SSRF private URLs with 400", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/v1/media/inspect",
      payload: {
        platform: "youtube",
        toolCategory: "IMAGE",
        sourceType: "URL",
        sourceUrl: "http://169.254.169.254/latest/meta-data/"
      }
    });
    expect(res.statusCode).toBe(400);
    await app.close();
  });

  it("GET /api/v1/media/direct-download blocks social hosts and SSRF", async () => {
    const app = await buildApp();
    const yt = await app.inject({
      method: "GET",
      url: "/api/v1/media/direct-download?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3DdQw4w9WgXcQ"
    });
    expect(yt.statusCode).toBe(422);

    const ssrf = await app.inject({
      method: "GET",
      url: "/api/v1/media/direct-download?url=http%3A%2F%2F127.0.0.1%2Fsecret.mp4"
    });
    expect(ssrf.statusCode).toBe(400);
    await app.close();
  });
});
