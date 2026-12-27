# MediaFlow — Database Schema & ER Diagram

Database: **PostgreSQL 16** managed with **Prisma ORM** (`apps/api/prisma/schema.prisma`).
Initial SQL migration: `apps/api/prisma/migrations/20261227000000_init/migration.sql`.

## Entity-Relationship Diagram

```mermaid
erDiagram
  roles ||--o{ users : assigns
  roles ||--o{ role_permissions : grants
  permissions ||--o{ role_permissions : included_in
  users ||--|| user_profiles : has
  users ||--o{ user_sessions : owns
  users ||--o{ media_jobs : submits
  users ||--o{ media_files : owns
  users ||--o{ downloads : performs
  users ||--o{ subscriptions : holds
  users ||--o{ payment_transactions : initiates
  users ||--o{ usage_records : tracks
  users ||--o{ api_usage : incurs
  users ||--o{ notifications : receives
  users ||--o{ support_tickets : files
  users ||--o{ audit_logs : triggers
  platforms ||--o{ media_jobs : categorizes
  media_files ||--o{ media_jobs : input_or_output
  media_jobs ||--o| media_metadata : describes
  media_jobs ||--o{ processing_history : logs
  media_jobs ||--o{ downloads : yields
  subscription_plans ||--o{ subscriptions : defines
  subscriptions ||--o{ payment_transactions : billed_by
```

## Security & Retention Notes

- Passwords are stored strictly as **Argon2id** hashes in `users.password_hash` (`null` for OAuth-only or soft-deleted users).
- Refresh, email verification, and password reset tokens are stored exclusively as **SHA-256** hex digests.
- `users`, `media_jobs`, and `media_files` support soft deletion (`deleted_at`).
- `media_files.expires_at` drives automated S3/R2 deletion inside `apps/worker/src/cleanup.ts`.
- All foreign keys and hot query patterns (`user_id + created_at`, `status + created_at`, `expires_at`) are indexed.
