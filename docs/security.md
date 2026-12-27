# MediaFlow — Security & Production Launch Checklist

## Security Controls Implemented
- **Password Hashing**: Argon2id (`memoryCost: 19456`, `timeCost: 2`).
- **Session Security**: Short-lived JWT access tokens (`jose`, HS256) + opaque refresh tokens stored as SHA-256 hashes with **rotation on every refresh**, `HttpOnly`, `SameSite=Lax`, `Secure` (production).
- **Brute-Force Protection**: Per-account lockout after 5 failed attempts (15 min) + `@fastify/rate-limit` on auth, upload, inspection, job, and support routes.
- **Authorization**: Server-side ownership check on every job, file, session, and download; RBAC guard (`USER`, `SUPPORT`, `ADMIN`, `SUPER_ADMIN`) on `/api/v1/admin/*`.
- **SSRF Protection**: `isSafePublicHttpsUrl()` rejects non-HTTP(S) schemes, credentials in URLs, `localhost`, `.internal`, `.local`, loopback, RFC1918 private IPs, and cloud metadata IP `169.254.169.254`.
- **Command Injection Prevention**: Worker invokes `ffmpeg` and `ffprobe` exclusively via `spawn(bin, argsArray)` — zero shell string interpolation.
- **Storage Security**: Private S3/R2 bucket, presigned PUT/GET URLs with short TTLs, server-side MIME allow-list, size & quota checks, automated expiration cleanup.
- **Payment Security**: Razorpay signature and webhook verified via HMAC-SHA256 with `crypto.timingSafeEqual`. Frontend never dictates subscription status.
- **XSS / CSP**: React auto-escaping, zero `innerHTML`/`onclick` strings, Helmet headers, Nginx CSP template, strict CORS allow-list.
- **Privacy (DPDP Act 2023)**: Explicit consent checkbox at registration, data export (`GET /users/export`), account deletion (`DELETE /users/account`), automatic media cleanup.

## Production Launch Checklist (Complete Before Public Traffic)
- [ ] Run `pnpm install`, `pnpm typecheck`, `pnpm test`, `pnpm build` in CI and locally.
- [ ] Run `pnpm audit --audit-level=high` and resolve critical/high advisories.
- [ ] Provision production PostgreSQL, Redis, and private Cloudflare R2 bucket.
- [ ] Generate cryptographically strong secrets for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECRET`, and `SEED_ADMIN_PASSWORD`.
- [ ] Add official platform API credentials (`YOUTUBE_API_KEY`, Meta/TikTok/X OAuth keys if approved) and STT key (`OPENAI_API_KEY` or `DEEPGRAM_API_KEY`).
- [ ] Configure Razorpay live keys + webhook endpoint (`/api/v1/payments/webhooks/razorpay`) and test refund/failure events.
- [ ] Replace placeholder contact emails (`support@mediaflow.example`, `legal@mediaflow.example`) and add legal business entity address.
- [ ] Configure Sentry DSN, uptime monitor against `/ready`, and alert notifications.
- [ ] Add antivirus/ClamAV scanning stage before worker FFmpeg execution if accepting untrusted public uploads at scale.
- [ ] Execute k6/Autocannon load testing before publishing concurrency claims.
