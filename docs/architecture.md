# MediaFlow — System Architecture

## High-Level Topology

We standardize on one coherent cloud stack: **Cloudflare (DNS, CDN, WAF, R2 Object Storage)** paired with **AWS (ECS Fargate, RDS PostgreSQL 16, ElastiCache Redis 7, Secrets Manager, CloudWatch)**. Local development runs identically using Docker Compose (`postgres`, `redis`, `minio`).

```mermaid
flowchart LR
  User["Browser / PWA / Android App"] --> CF["Cloudflare DNS, CDN & WAF"]
  CF --> Web["Next.js 15 Web App (ECS)"]
  CF --> Api["Fastify REST + SSE API (ECS)"]
  Api --> Pg[("PostgreSQL 16 (RDS)")]
  Api --> Redis[("Redis 7 (ElastiCache)")]
  Api --> R2[("Private Storage (Cloudflare R2 / S3)")]
  User -- "Presigned PUT/GET" --> R2
  Redis -- "BullMQ Jobs" --> Worker["Media Worker (ECS + FFmpeg)"]
  Worker --> Pg
  Worker --> R2
  Worker -- "Pub/Sub Progress" --> Redis
  Worker --> Official["Official APIs (YouTube v3, Whisper/Deepgram)"]
```

## Monorepo Layout

- `apps/web` — Next.js 15 (App Router, React 19, Tailwind v4, Framer Motion, TanStack Query, RHF/Zod, PWA).
- `apps/api` — Fastify 5 modular REST + SSE API with Prisma ORM, Argon2id, JWT refresh rotation, BullMQ producer, Razorpay webhooks, and admin RBAC.
- `apps/worker` — BullMQ consumer executing safe FFmpeg `spawn()` pipelines, official YouTube Data API v3 metadata/thumbnail retrieval, STT transcription adapters, dead-letter forwarding, and recurring expired-file cleanup.
- `apps/android` — Capacitor 6 Android wrapper loading MediaFlow HTTPS origin with native status bar, splash screen, back button, network monitoring, and release signing configuration.
- `packages/types` — Shared TypeScript domain contracts.
- `packages/validation` — Shared Zod schemas (including SSRF-blocking URL validation and password policy).
- `packages/shared` — Platform registry, formatters, constants, YouTube ID extraction.
- `infrastructure/` — Dockerfiles, Nginx security headers, alert rules.
- `.github/workflows/` — CI, security audit, and AWS ECR/ECS deployment pipeline.

## Provider-Based Platform Integration Rules

| Platform | URL Mode | Upload Mode | Required Credentials / Approval |
| --- | --- | --- | --- |
| YouTube | Official Data API v3 (metadata, thumbnails) | FFmpeg / STT | `YOUTUBE_API_KEY`; OAuth required for captions |
| Instagram | Requires OAuth / Meta Graph API | FFmpeg / STT | `META_APP_ID`, `META_APP_SECRET`, App Review |
| Facebook | Requires OAuth / Meta Graph API | FFmpeg / STT | `META_APP_ID`, `META_APP_SECRET`, App Review |
| TikTok | Requires OAuth / Display API v2 | FFmpeg / STT | `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET` |
| Snapchat | Unsupported (no public URL API) | FFmpeg / STT | None (user-exported files only) |
| X / Twitter | Requires X API v2 access | FFmpeg / STT | `X_BEARER_TOKEN` (paid tier) |
| Direct Upload | N/A | FFmpeg / STT | `STT_PROVIDER` only for transcription |

MediaFlow **never** scrapes protected pages, bypasses DRM, or simulates processing outputs.
