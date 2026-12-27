# MediaFlow — REST & SSE API Documentation

Base URL (local): `http://localhost:4000/api/v1`
Health checks: `GET /health`, `GET /ready`

All authenticated routes accept either `HttpOnly` cookie `mf_access` (web default) or `Authorization: Bearer <token>`.

## Error Format

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Human-readable message",
    "details": [],
    "requestId": "req-..."
  }
}
```

## Auth (`/auth`)
- `POST /register` — Create user with explicit Terms & DPDP consent; issues session cookies.
- `POST /login` — Authenticate with Argon2id; enforces 5-attempt lockout (15m).
- `POST /refresh` — Rotates opaque refresh token stored hashed in `user_sessions`.
- `POST /logout` — Revokes current session & clears cookies.
- `POST /verify-email` — Verifies token from registration email.
- `POST /forgot-password` — Enumeration-safe reset request.
- `POST /reset-password` — Resets password and revokes all active sessions.
- `GET /me` — Current user & effective server-verified plan tier.
- `GET /sessions` / `DELETE /sessions/:id` — Active device session management.
- `GET /google` — Google OAuth redirect (requires `GOOGLE_CLIENT_ID` / `GOOGLE_CALLBACK_URL`).

## Users (`/users`)
- `PATCH /profile` — Update display name, bio, locale, theme preference.
- `GET /export` — DPDP Act personal data JSON export.
- `DELETE /account` — Soft delete + anonymize email + revoke sessions + expire all files.

## Platforms & Media (`/platforms`, `/media`)
- `GET /platforms` — All platforms + live credential-based `integrationStatus` + `sttStatus`.
- `GET /platforms/:slug` — Single platform details.
- `POST /media/inspect` — Inspect official YouTube URL, social integration status, or confirmed uploaded file. Returns real supported options only.

## Storage (`/storage`)
- `POST /presign-upload` — Enforces MIME allow-list, single-file cap, and storage quota; returns presigned PUT URL.
- `POST /files/:id/confirm` — Verifies object existence via S3/R2 `HeadObject`.
- `GET /files` — User's active temporary files & total used bytes.
- `DELETE /files/:id` — Deletes storage object and soft-deletes DB record.

## Processing & Downloads (`/processing`, `/downloads`)
- `POST /processing/jobs` — Requires `rightsAttested: true`, checks daily quota, enqueues BullMQ job.
- `GET /processing/jobs` — Paginated list of caller's jobs.
- `GET /processing/jobs/:id` — Job details & full `processing_history`.
- `POST /processing/jobs/:id/cancel` — Cancels waiting/processing job owned by caller.
- `GET /processing/jobs/:id/events` — **Server-Sent Events (SSE)** live progress stream via Redis Pub/Sub.
- `POST /processing/jobs/:id/download` — Records `downloads` row & returns temporary presigned GET URL.
- `GET /downloads` — Paginated download audit log.

## Subscriptions, Payments, Usage, Support & Notifications
- `GET /subscriptions/plans`, `GET /subscriptions/me`, `POST /subscriptions/cancel`
- `POST /payments/checkout`, `POST /payments/razorpay/verify`, `POST /payments/webhooks/razorpay`, `POST /payments/google-play/verify`
- `GET /usage/summary`
- `GET /notifications`, `POST /notifications/:id/read`, `GET /notifications/announcements`
- `POST /support/tickets`, `GET /support/tickets/mine`

## Admin (`/admin` — RBAC: `ADMIN` / `SUPER_ADMIN`, tickets also `SUPPORT`)
- `GET /admin/overview` — Users, jobs, revenue, storage, API calls, queue counts, STT status.
- `GET /admin/users`, `PATCH /admin/users/:id` — Role change / suspend.
- `GET /admin/jobs` — Recent jobs across platform.
- `GET /admin/platforms`, `PATCH /admin/platforms/:id` — Toggle platform availability.
- `GET /admin/plans`, `PATCH /admin/plans/:id` — Configure pricing, daily limits, upload sizes, retention.
- `GET /admin/tickets`, `PATCH /admin/tickets/:id` — Manage & resolve tickets.
- `GET /admin/audit-logs`, `POST /admin/announcements`
