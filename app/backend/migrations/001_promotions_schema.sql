-- Promotions Tracker tables in the shared homelab database.
-- Existing Vikunja tables belong in schema "vikunja".
-- Promotions Tracker owns schema "promotions".
-- Apply after the existing Vikunja database has been renamed to homelab.

CREATE SCHEMA IF NOT EXISTS promotions;

CREATE TABLE IF NOT EXISTS promotions.senders (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email TEXT NOT NULL,
    display_name TEXT,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT senders_email_not_blank CHECK (length(trim(email)) > 3)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_promotions_senders_email_lower
    ON promotions.senders (lower(email));

CREATE TABLE IF NOT EXISTS promotions.messages (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    gmail_message_id TEXT NOT NULL UNIQUE,
    gmail_thread_id TEXT,
    sender_id BIGINT NOT NULL REFERENCES promotions.senders(id) ON DELETE RESTRICT,
    from_address TEXT NOT NULL,
    subject TEXT NOT NULL DEFAULT '',
    received_at TIMESTAMPTZ,
    snippet TEXT,
    body_text TEXT,
    processing_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (processing_status IN ('pending', 'processed', 'failed', 'ignored')),
    processing_error TEXT,
    first_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_scanned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    trash_after TIMESTAMPTZ,
    trashed_at TIMESTAMPTZ,
    CONSTRAINT messages_trash_state_consistent
        CHECK (trashed_at IS NULL OR trash_after IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS ix_promotions_messages_sender_received
    ON promotions.messages (sender_id, received_at DESC);

CREATE INDEX IF NOT EXISTS ix_promotions_messages_retention
    ON promotions.messages (trash_after)
    WHERE trash_after IS NOT NULL AND trashed_at IS NULL;

CREATE TABLE IF NOT EXISTS promotions.promotions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    message_id BIGINT NOT NULL UNIQUE
        REFERENCES promotions.messages(id) ON DELETE RESTRICT,
    title TEXT NOT NULL,
    description TEXT,
    promo_code TEXT,
    starts_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'active', 'expired', 'ignored')),
    is_new BOOLEAN NOT NULL DEFAULT TRUE,
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT promotions_expiration_after_start
        CHECK (starts_at IS NULL OR expires_at IS NULL OR expires_at >= starts_at)
);

CREATE INDEX IF NOT EXISTS ix_promotions_status_expiration
    ON promotions.promotions (status, expires_at);

CREATE TABLE IF NOT EXISTS promotions.digest_runs (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    recipient TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'running'
        CHECK (status IN ('running', 'sent', 'failed', 'skipped')),
    subject TEXT,
    promotion_count INTEGER NOT NULL DEFAULT 0,
    error_message TEXT,
    gmail_message_id TEXT
);

CREATE INDEX IF NOT EXISTS ix_promotions_digest_runs_requested
    ON promotions.digest_runs (requested_at DESC);

CREATE TABLE IF NOT EXISTS promotions.settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON SCHEMA promotions IS
    'Promotions Tracker data isolated within shared homelab PostgreSQL database.';
COMMENT ON TABLE promotions.senders IS
    'Explicit user-managed sender allowlist. No Gmail sender suggestions or auto-discovery.';
COMMENT ON TABLE promotions.messages IS
    'Gmail message metadata and retention state. Unprocessed/failed messages are never auto-trashed.';
COMMENT ON TABLE promotions.promotions IS
    'Promotion details extracted from sender-approved Gmail messages and reviewed by the user.';
