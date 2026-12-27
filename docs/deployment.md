# MediaFlow — Deployment Guide (Local, Staging & Production)

## 1. Local Development

Prerequisites: Node.js 22+, pnpm 9+, Docker Desktop, FFmpeg (if running worker outside Docker).

```bash
cd mediaflow
cp .env.example .env
# Generate real local JWT secrets:
# openssl rand -hex 64
docker compose up -d postgres redis minio minio-init
pnpm install
pnpm db:generate
pnpm --filter @mediaflow/api prisma:deploy
pnpm db:seed
pnpm dev
```

Access:
- Web: `http://localhost:3000`
- API: `http://localhost:4000/health`
- MinIO Console: `http://localhost:9001` (`minioadmin` / `minioadmin`)

## 2. Production Stack (Cloudflare + AWS)

1. **Cloudflare R2** — Create private bucket `mediaflow-private` (no public access). Configure CORS rule allowing `PUT`/`GET` from `https://app.yourdomain.com`. Add lifecycle rule to delete objects older than 14 days as a safety backstop.
2. **AWS RDS PostgreSQL 16** — Enable automated daily backups (7–30 day retention), encryption at rest, Multi-AZ for production, and restrict security group to ECS tasks only.
3. **AWS ElastiCache Redis 7** — Enable TLS, `noeviction` memory policy for BullMQ, private subnet access only.
4. **AWS Secrets Manager** — Store `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECRET`, `DATABASE_URL`, `REDIS_URL`, `STORAGE_*`, `RAZORPAY_*`, `YOUTUBE_API_KEY`, and `OPENAI_API_KEY`/`DEEPGRAM_API_KEY`.
5. **AWS ECS Fargate** — Deploy 3 services from ECR images built via `.github/workflows/deploy.yml`:
   - `mediaflow-web` (port 3000, autoscaling CPU > 65%)
   - `mediaflow-api` (port 4000, health check `/health`, readiness `/ready`)
   - `mediaflow-worker` (no inbound port, FFmpeg included, autoscale on BullMQ waiting depth)
6. **Database Migrations** — Run `pnpm --filter @mediaflow/api prisma:deploy` as a one-off ECS task **before** shifting traffic to a new API release.

## 3. Custom Domain & DNS (Cloudflare)

| Record | Name | Target | Proxy |
| --- | --- | --- | --- |
| `CNAME` | `app` | Web ALB DNS name | Proxied (orange cloud) |
| `CNAME` | `api` | API ALB DNS name | Proxied (orange cloud) |

SSL/TLS Mode: **Full (strict)** with Always Use HTTPS enabled and HSTS turned on after verification.

## 4. Environments Matrix

- **Local** (`APP_ENV=local`): Docker Compose Postgres/Redis/MinIO, `EMAIL_PROVIDER=console`, `COOKIE_SECURE=false`.
- **Staging** (`APP_ENV=staging`): Separate RDS DB, separate R2 bucket, Razorpay **test** keys, separate subdomain (`staging.yourdomain.com`).
- **Production** (`APP_ENV=production`): Separate secrets, live Razorpay keys, Sentry DSN, strict `COOKIE_SECURE=true`, daily backup restore drill.

## 5. Backup & Disaster Recovery

- **RPO**: ≤ 5 minutes (RDS automated point-in-time recovery).
- **RTO**: ≤ 30 minutes (redeploy ECS task definitions from immutable ECR image tags + restore RDS snapshot).
- Perform a test snapshot restore quarterly before onboarding paying customers.
