# MediaFlow — All Your Media Tools

Production monorepo transforming the original single-file prototype (`../mediaflow_index.html`, backed up in `backup/mediaflow_index.html`) into a real SaaS platform across **Web**, **Progressive Web App (PWA)**, and **Android (Capacitor)**.

## Monorepo Structure

```text
mediaflow/
├── apps/
│   ├── web/         # Next.js 15 + React 19 + Tailwind CSS + PWA (18 routes)
│   ├── api/         # Fastify 5 REST & SSE API + Prisma PostgreSQL (13 modules)
│   ├── worker/      # BullMQ background worker (FFmpeg + STT + YouTube API + Cleanup)
│   └── android/     # Capacitor 6 Android project scaffold
├── packages/
│   ├── types/       # Shared domain TypeScript interfaces
│   ├── validation/  # Shared Zod schemas (SSRF protection, password policy, uploads)
│   ├── shared/      # Platform registry, formatters, constants
│   └── config/      # Shared workspace configuration
├── infrastructure/
│   ├── docker/      # Multi-stage Dockerfiles (api, worker w/ ffmpeg, web)
│   ├── deployment/  # Nginx security headers & CSP template
│   └── monitoring/  # Prometheus/CloudWatch alert rules
├── docs/            # Audit, checklist, architecture, DB ER, API, deploy, Android, security
├── .github/workflows/
├── backup/          # SHA-256 verified backup of original mediaflow_index.html
├── docker-compose.yml
└── .env.example
```

## Quick Start

```bash
cp .env.example .env
# Edit .env with generated secrets (openssl rand -hex 64)
docker compose up -d postgres redis minio minio-init
pnpm install
pnpm db:generate
pnpm --filter @mediaflow/api prisma:deploy
pnpm db:seed
pnpm dev
```

## Key Documentation
- [Audit & Checklist](docs/AUDIT_AND_CHECKLIST.md)
- [System Architecture](docs/architecture.md)
- [Database Schema & ER Diagram](docs/database.md)
- [API Documentation](docs/api-documentation.md)
- [Deployment Guide](docs/deployment.md)
- [Android & Play Store Guide](docs/android-release.md)
- [Security & Launch Checklist](docs/security.md)

## Responsible Media Use
MediaFlow implements **only legitimate, authorized integrations** (official platform APIs + FFmpeg processing on user-uploaded files). Unauthorized scraping, DRM bypassing, and fabricated progress/resolutions are intentionally absent.
