-- MediaFlow Initial PostgreSQL Migration
-- Generated from prisma/schema.prisma (keep in sync with `prisma migrate dev`)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE "UserRoleName" AS ENUM ('USER', 'SUPPORT', 'ADMIN', 'SUPER_ADMIN');
CREATE TYPE "IntegrationStatusEnum" AS ENUM ('CONNECTED', 'AVAILABLE', 'TEMPORARILY_UNAVAILABLE', 'REQUIRES_AUTHORIZATION', 'UNSUPPORTED');
CREATE TYPE "ToolCategoryEnum" AS ENUM ('VIDEO', 'AUDIO', 'IMAGE', 'TRANSCRIPTION');
CREATE TYPE "SourceTypeEnum" AS ENUM ('URL', 'UPLOAD');
CREATE TYPE "JobStatusEnum" AS ENUM ('WAITING', 'VALIDATING', 'PROCESSING', 'COMPLETED', 'FAILED', 'CANCELLED');
CREATE TYPE "FileKindEnum" AS ENUM ('INPUT_UPLOAD', 'PROCESSED_OUTPUT', 'THUMBNAIL', 'TRANSCRIPT');
CREATE TYPE "PlanTierEnum" AS ENUM ('FREE', 'PRO', 'PREMIUM');
CREATE TYPE "SubscriptionStatusEnum" AS ENUM ('ACTIVE', 'TRIALING', 'PAST_DUE', 'CANCELLED', 'EXPIRED');
CREATE TYPE "PaymentProviderEnum" AS ENUM ('RAZORPAY', 'GOOGLE_PLAY', 'MANUAL');
CREATE TYPE "PaymentStatusEnum" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED', 'REFUNDED');
CREATE TYPE "TicketStatusEnum" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');
CREATE TYPE "TicketCategoryEnum" AS ENUM ('TECHNICAL', 'BILLING', 'ACCOUNT', 'COPYRIGHT_DMCA', 'API_ACCESS', 'OTHER');
CREATE TYPE "AnnouncementSeverityEnum" AS ENUM ('INFO', 'WARNING', 'CRITICAL');

CREATE TABLE "roles" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "name" "UserRoleName" NOT NULL UNIQUE,
  "description" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "permissions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "key" TEXT NOT NULL UNIQUE,
  "description" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "role_permissions" (
  "role_id" UUID NOT NULL REFERENCES "roles"("id") ON DELETE CASCADE,
  "permission_id" UUID NOT NULL REFERENCES "permissions"("id") ON DELETE CASCADE,
  PRIMARY KEY ("role_id", "permission_id")
);

CREATE TABLE "users" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "email" TEXT NOT NULL UNIQUE,
  "password_hash" TEXT,
  "google_id" TEXT UNIQUE,
  "role_id" UUID NOT NULL REFERENCES "roles"("id"),
  "email_verified_at" TIMESTAMPTZ,
  "is_suspended" BOOLEAN NOT NULL DEFAULT FALSE,
  "suspension_reason" TEXT,
  "consent_data_processing" BOOLEAN NOT NULL DEFAULT FALSE,
  "consent_accepted_at" TIMESTAMPTZ,
  "failed_login_attempts" INTEGER NOT NULL DEFAULT 0,
  "locked_until" TIMESTAMPTZ,
  "last_login_at" TIMESTAMPTZ,
  "deleted_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX "idx_users_role_id" ON "users"("role_id");
CREATE INDEX "idx_users_created_at" ON "users"("created_at");
CREATE INDEX "idx_users_deleted_at" ON "users"("deleted_at");

CREATE TABLE "user_profiles" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL UNIQUE REFERENCES "users"("id") ON DELETE CASCADE,
  "full_name" TEXT NOT NULL,
  "bio" TEXT,
  "avatar_url" TEXT,
  "locale" TEXT NOT NULL DEFAULT 'en-IN',
  "theme_preference" TEXT NOT NULL DEFAULT 'system',
  "marketing_opt_in" BOOLEAN NOT NULL DEFAULT FALSE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "user_sessions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "refresh_token_hash" TEXT NOT NULL UNIQUE,
  "user_agent" TEXT,
  "ip_address" TEXT,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "revoked_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX "idx_user_sessions_user_revoked" ON "user_sessions"("user_id", "revoked_at");
CREATE INDEX "idx_user_sessions_expires" ON "user_sessions"("expires_at");

CREATE TABLE "email_verification_tokens" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "token_hash" TEXT NOT NULL UNIQUE,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "used_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "password_reset_tokens" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "token_hash" TEXT NOT NULL UNIQUE,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "used_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "platforms" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "slug" TEXT NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "tagline" TEXT NOT NULL,
  "integration_status" "IntegrationStatusEnum" NOT NULL DEFAULT 'REQUIRES_AUTHORIZATION',
  "is_enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "policy_note" TEXT NOT NULL,
  "last_checked_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "media_files" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "kind" "FileKindEnum" NOT NULL,
  "bucket" TEXT NOT NULL,
  "object_key" TEXT NOT NULL UNIQUE,
  "original_name" TEXT NOT NULL,
  "mime_type" TEXT NOT NULL,
  "size_bytes" BIGINT NOT NULL,
  "checksum_sha256" TEXT,
  "is_uploaded" BOOLEAN NOT NULL DEFAULT FALSE,
  "scan_status" TEXT NOT NULL DEFAULT 'PENDING',
  "expires_at" TIMESTAMPTZ,
  "deleted_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX "idx_media_files_user_deleted" ON "media_files"("user_id", "deleted_at");
CREATE INDEX "idx_media_files_expires" ON "media_files"("expires_at");

CREATE TABLE "media_jobs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "platform_id" UUID NOT NULL REFERENCES "platforms"("id"),
  "input_file_id" UUID REFERENCES "media_files"("id") ON DELETE SET NULL,
  "output_file_id" UUID REFERENCES "media_files"("id") ON DELETE SET NULL,
  "tool_category" "ToolCategoryEnum" NOT NULL,
  "source_type" "SourceTypeEnum" NOT NULL,
  "source_url" TEXT,
  "selected_option_id" TEXT NOT NULL,
  "language" TEXT,
  "status" "JobStatusEnum" NOT NULL DEFAULT 'WAITING',
  "progress" INTEGER,
  "stage" TEXT NOT NULL DEFAULT 'Queued',
  "bull_job_id" TEXT,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "priority" INTEGER NOT NULL DEFAULT 5,
  "rights_attested_at" TIMESTAMPTZ NOT NULL,
  "error_code" TEXT,
  "error_message" TEXT,
  "result_text" TEXT,
  "started_at" TIMESTAMPTZ,
  "completed_at" TIMESTAMPTZ,
  "cancelled_at" TIMESTAMPTZ,
  "expires_at" TIMESTAMPTZ,
  "deleted_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX "idx_media_jobs_user_created" ON "media_jobs"("user_id", "created_at" DESC);
CREATE INDEX "idx_media_jobs_status_created" ON "media_jobs"("status", "created_at");
CREATE INDEX "idx_media_jobs_expires" ON "media_jobs"("expires_at");

CREATE TABLE "media_metadata" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "job_id" UUID NOT NULL UNIQUE REFERENCES "media_jobs"("id") ON DELETE CASCADE,
  "external_id" TEXT,
  "title" TEXT,
  "author" TEXT,
  "duration_seconds" INTEGER,
  "width" INTEGER,
  "height" INTEGER,
  "codec" TEXT,
  "thumbnail_url" TEXT,
  "raw_json" JSONB,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "processing_history" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "job_id" UUID NOT NULL REFERENCES "media_jobs"("id") ON DELETE CASCADE,
  "status" "JobStatusEnum" NOT NULL,
  "stage" TEXT NOT NULL,
  "progress" INTEGER,
  "message" TEXT,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX "idx_processing_history_job" ON "processing_history"("job_id", "created_at");

CREATE TABLE "downloads" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "job_id" UUID NOT NULL REFERENCES "media_jobs"("id") ON DELETE CASCADE,
  "media_file_id" UUID NOT NULL REFERENCES "media_files"("id") ON DELETE CASCADE,
  "ip_address" TEXT,
  "user_agent" TEXT,
  "downloaded_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX "idx_downloads_user_date" ON "downloads"("user_id", "downloaded_at" DESC);

CREATE TABLE "subscription_plans" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "tier" "PlanTierEnum" NOT NULL UNIQUE,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "price_inr_monthly" INTEGER NOT NULL,
  "price_inr_yearly" INTEGER NOT NULL,
  "daily_job_limit" INTEGER NOT NULL,
  "max_upload_size_mb" INTEGER NOT NULL,
  "storage_quota_mb" INTEGER NOT NULL,
  "queue_priority" INTEGER NOT NULL DEFAULT 5,
  "retention_hours" INTEGER NOT NULL DEFAULT 24,
  "features" TEXT[] NOT NULL DEFAULT '{}',
  "is_active" BOOLEAN NOT NULL DEFAULT TRUE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE "subscriptions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "plan_id" UUID NOT NULL REFERENCES "subscription_plans"("id"),
  "provider" "PaymentProviderEnum" NOT NULL,
  "external_subscription_id" TEXT UNIQUE,
  "status" "SubscriptionStatusEnum" NOT NULL DEFAULT 'ACTIVE',
  "interval" TEXT NOT NULL DEFAULT 'MONTHLY',
  "current_period_start" TIMESTAMPTZ NOT NULL,
  "current_period_end" TIMESTAMPTZ NOT NULL,
  "cancel_at_period_end" BOOLEAN NOT NULL DEFAULT FALSE,
  "cancelled_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX "idx_subscriptions_user_status" ON "subscriptions"("user_id", "status");

CREATE TABLE "payment_transactions" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "subscription_id" UUID REFERENCES "subscriptions"("id") ON DELETE SET NULL,
  "provider" "PaymentProviderEnum" NOT NULL,
  "external_order_id" TEXT UNIQUE,
  "external_payment_id" TEXT UNIQUE,
  "amount_paise" INTEGER NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "status" "PaymentStatusEnum" NOT NULL DEFAULT 'PENDING',
  "raw_payload" JSONB,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX "idx_payments_user_date" ON "payment_transactions"("user_id", "created_at" DESC);

CREATE TABLE "usage_records" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "usage_date" DATE NOT NULL,
  "jobs_count" INTEGER NOT NULL DEFAULT 0,
  "storage_bytes" BIGINT NOT NULL DEFAULT 0,
  "api_calls" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE ("user_id", "usage_date")
);

CREATE TABLE "api_usage" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "provider" TEXT NOT NULL,
  "endpoint" TEXT NOT NULL,
  "status_code" INTEGER NOT NULL,
  "latency_ms" INTEGER NOT NULL,
  "quota_units" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX "idx_api_usage_provider_date" ON "api_usage"("provider", "created_at");

CREATE TABLE "notifications" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "type" TEXT NOT NULL DEFAULT 'INFO',
  "read_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX "idx_notifications_user_read" ON "notifications"("user_id", "read_at", "created_at" DESC);

CREATE TABLE "support_tickets" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "user_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "contact_email" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "category" "TicketCategoryEnum" NOT NULL,
  "message" TEXT NOT NULL,
  "status" "TicketStatusEnum" NOT NULL DEFAULT 'OPEN',
  "admin_reply" TEXT,
  "resolved_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX "idx_tickets_status_created" ON "support_tickets"("status", "created_at" DESC);

CREATE TABLE "audit_logs" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "actor_id" UUID REFERENCES "users"("id") ON DELETE SET NULL,
  "action" TEXT NOT NULL,
  "resource" TEXT NOT NULL,
  "resource_id" TEXT,
  "ip_address" TEXT,
  "user_agent" TEXT,
  "metadata" JSONB,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX "idx_audit_logs_actor_date" ON "audit_logs"("actor_id", "created_at" DESC);
CREATE INDEX "idx_audit_logs_action_date" ON "audit_logs"("action", "created_at" DESC);

CREATE TABLE "system_announcements" (
  "id" UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  "title" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "severity" "AnnouncementSeverityEnum" NOT NULL DEFAULT 'INFO',
  "active" BOOLEAN NOT NULL DEFAULT TRUE,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
