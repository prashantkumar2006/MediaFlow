# MediaFlow — Existing Prototype Audit & Master Development Checklist

## 1. Original Prototype Audit (`mediaflow_index.html`)

- **Backup Created**: `backup/mediaflow_index.html` (SHA-256 verified identical to original `../mediaflow_index.html`).
- **Lines Inspected**: 1–120 (entire single-file HTML/CSS/JS prototype).

### Preserved Brand & Design Direction
- Brand name: **MediaFlow — All your media tools**
- Primary blue-and-white palette: `#f7f9fc` background, `#fff` elevated cards, `#10213d` ink, `#6c7b91` muted ink, `#dce7f3` borders, `#1685e8` / `#56b8ff` brand blues, `#eaf5ff` soft tint, ambient pastel orbs, gradient display headlines.
- All 6 platforms preserved: **YouTube**, **Instagram**, **Facebook**, **TikTok**, **Snapchat**, **X / Twitter**.
- All 4 tool categories preserved: **Video**, **Audio**, **Thumbnail/Image**, **Transcription**.
- Guided step-by-step workflow UX and `prefers-reduced-motion` support preserved.

### Identified Gaps, Simulated Features & Security Issues
1. **No routing or multi-page structure**: Only 3 DOM-toggled `<section>` views (`home`, `platform`, `workflow`) with no URLs, auth, dashboard, legal pages, billing, or admin.
2. **Hardcoded / simulated data**: `toolsByPlatform` object, static quality choices (`1080p`, `720p`, `480p`), placeholder thumbnail screen, `"Frontend demo complete"` result step, toast-only `"How it works"`.
3. **No backend, DB, storage, or queue**: Zero persistence, zero real processing, zero file uploads, zero real progress tracking.
4. **Security issues**:
   - Inline `<script>` and `onclick` handlers incompatible with strict Content-Security-Policy (CSP).
   - `innerHTML` string interpolation with fragile quote escaping (`pick('${a.replace(...)}')`).
   - Naive `new URL(sourceUrl)` validation (permits `javascript:`, `file:`, private IP SSRF vectors).
   - No CSRF, rate limiting, auth, authorization, ownership checks, or MIME/size validation.
5. **Accessibility / UX gaps**: Missing dark theme, skip links, semantic landmarks, focus-visible rings, ARIA live announcements, PWA manifest/service worker, offline state, SEO metadata, legal/DPDP disclosures.

---

## 2. Phase-by-Phase Execution Checklist

- [x] **Phase 1 — Existing project audit & architecture**
  - [x] Inspect `mediaflow_index.html` and back it up with SHA-256 verification.
  - [x] Define monorepo structure (`apps/web`, `apps/api`, `apps/worker`, `apps/android`, `packages/*`, `infrastructure/*`, `docs/*`).
  - [x] Document technical architecture, ER diagram, security model, and external API requirements.
- [ ] **Phase 2 — Frontend (`apps/web`)**
  - [x] Next.js 15 + React 19 + TypeScript + Tailwind CSS + Framer Motion + TanStack Query + RHF/Zod.
  - [x] Light/dark theme preserving MediaFlow blue-and-white identity.
  - [x] All 18 required routes created (landing, platforms, tools, workspace, progress, results, login, register, forgot-password, dashboard, profile/settings, pricing, usage history, help/support, privacy, terms, contact, admin).
  - [x] PWA manifest, PNG icons (192/512), service worker, offline banner, responsive mobile nav, `not-found.tsx`, `error.tsx`, `loading.tsx`.
- [ ] **Phase 3 — Backend & Database (`apps/api`)**
  - [x] Normalized PostgreSQL Prisma schema (all 18 required tables, enums, indexes, soft deletes).
  - [x] Initial migration SQL & seed script.
  - [x] All 13 backend modules implemented in Fastify + TypeScript with RBAC, Zod validation, rate limits, secure cookies, JWT refresh rotation, Google OAuth entry + callback, CSRF/helmet/CORS.
  - [x] Real error handling, structured Pino logging, health/readiness endpoints.
  - [x] Local `.env` generated with cryptographic random secrets (gitignored).
- [ ] **Phase 4 — Media Engine & Worker (`apps/worker`)**
  - [x] Provider-based platform integration system (`YouTube`, `Instagram`, `Facebook`, `TikTok`, `Snapchat`, `X`) with explicit integration status (`CONNECTED`, `AVAILABLE`, `TEMPORARILY_UNAVAILABLE`, `REQUIRES_AUTHORIZATION`, `UNSUPPORTED`).
  - [x] Real uploaded-media processing via FFmpeg (`spawn` arg arrays, zero shell interpolation) and pluggable STT adapter (OpenAI Whisper / Deepgram / disabled honest status).
  - [x] BullMQ queues, retries, timeouts, cancellation, dead-letter handling, Redis Pub/Sub SSE streaming, temporary file cleanup job.
- [ ] **Phase 5 — Cloud Infrastructure & CI/CD**
  - [x] Multi-stage Dockerfiles (`api`, `worker`, `web`), `docker-compose.yml` (Postgres, Redis, MinIO).
  - [x] Cloudflare + AWS deployment templates, nginx/security headers, monitoring config, k6 load-test smoke script.
  - [x] GitHub Actions CI/CD workflows (CI, Security scan, Deploy staging/prod).
- [ ] **Phase 6 — Monetization & Admin**
  - [x] Configurable Free / Pro / Premium plans stored in PostgreSQL & editable from Admin.
  - [x] Razorpay order/subscription + Checkout JS SDK modal + HMAC-SHA256 webhook verification.
  - [x] Google Play Billing server-side verification interface.
  - [x] Server-side quota enforcement & full protected Admin Dashboard (overview, users, jobs, platforms, plans, tickets, announcements, audit logs).
- [ ] **Phase 7 — Android (`apps/android`)**
  - [x] Capacitor config, native lifecycle/back-button/network/download bridge.
  - [x] Android project manifest, Gradle files, `MainActivity.java`, app theme, launcher mipmap icons, Play Store 512px icon & 1024×500 feature graphic, `assetlinks.json` template, permissions minimization.
  - [x] Release signing & Google Play Store submission checklist.
- [x] **Phase 8 — Testing & Verification**
  - [x] Unit & integration test suites authored (`packages/validation`, `apps/api/src/lib/crypto.test.ts`, `apps/api/src/app.test.ts`).
  - [x] Installed Node.js v22.14.0 (arm64) + pnpm 9.15.0; ran `pnpm install`, `prisma generate`, `pnpm build`, `pnpm typecheck`, and `pnpm test` — all green!
  - [ ] Run Docker Compose (`postgres`, `redis`, `minio`), `prisma migrate deploy`, `prisma seed`, FFmpeg worker E2E, k6 load test, and signed Android `.aab` build once Docker Desktop and Android Studio/SDK are installed.
- [ ] **Phase 9 — Production Launch**
  - [x] Documentation for domain/DNS, SSL/CDN, environment rollout, DPDP Act compliance, backups/DR, and Play Store release.
  - [ ] Provision real cloud credentials, official platform API keys, Razorpay keys, signing keystore, and run live staging E2E tests.
