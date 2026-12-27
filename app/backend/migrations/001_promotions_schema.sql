-- Promotions Tracker tables in the shared homelab database.
-- The existing nfc-music database and owner role are to be renamed to
-- homelab during a separately planned maintenance migration.
-- Use nfc_music_ prefix for SQL identifiers: PostgreSQL identifiers containing
-- hyphens require quoting and are error-prone.
-- Apply this migration only after the database rename and backup/verification.

CREATE TABLE IF NOT EXISTS public.nfc_music_promotions_senders (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email TEXT NOT NULL,
    display_name TEXT,
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT nfc_music_promotions_senders_email_check
        CHECK (length(trim(email)) > 3)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_nfc_music_promotions_senders_email_lower
    ON public.nfc_music_promotions_senders (lower(email));

CREATE TABLE IF NOT EXISTS public.nfc_music_promotions_messages (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    gmail_message_id TEXT NOT NULL UNIQUE,
    gmail_thread_id TEXT,
    sender_id BIGINT NOT NULL
        REFERENCES public.nfc_music_promotions_senders(id) ON DELETE RESTRICT,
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
    CONSTRAINT nfc_music_promotions_messages_trash_state_check
        CHECK (trashed_at IS NULL OR trash_after IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS ix_nfc_music_promotions_messages_sender_received
    ON public.nfc_music_promotions_messages (sender_id, received_at DESC);

CREATE INDEX IF NOT EXISTS ix_nfc_music_promotions_messages_retention
    ON public.nfc_music_promotions_messages (trash_after)
    WHERE trash_after IS NOT NULL AND trashed_at IS NULL;

CREATE TABLE IF NOT EXISTS public.nfc_music_promotions_promotions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    message_id BIGINT NOT NULL UNIQUE
        REFERENCES public.nfc_music_promotions_messages(id) ON DELETE RESTRICT,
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
    CONSTRAINT nfc_music_promotions_expiration_check
        CHECK (starts_at IS NULL OR expires_at IS NULL OR expires_at >= starts_at)
);

CREATE INDEX IF NOT EXISTS ix_nfc_music_promotions_promotions_status_expiration
    ON public.nfc_music_promotions_promotions (status, expires_at);

CREATE TABLE IF NOT EXISTS public.nfc_music_promotions_digest_runs (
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

CREATE INDEX IF NOT EXISTS ix_nfc_music_promotions_digest_runs_requested
    ON public.nfc_music_promotions_digest_runs (requested_at DESC);

CREATE TABLE IF NOT EXISTS public.nfc_music_promotions_settings (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.nfc_music_promotions_senders IS
    'Explicit user-managed sender allowlist. No Gmail sender suggestions or auto-discovery.';
COMMENT ON TABLE public.nfc_music_promotions_messages IS
    'Gmail message metadata and retention state. Unprocessed/failed messages are never auto-trashed.';
COMMENT ON TABLE public.nfc_music_promotions_promotions IS
    'Promotion details extracted from sender-approved Gmail messages and reviewed by the user.';
