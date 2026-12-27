# Promotions Tracker implementation

## Product behavior

Promotions Tracker is a private feature inside the existing homepage application. It is available only through Tailscale-protected routes.

### Sender management

- Users manually enter sender email addresses.
- No Gmail sender suggestions, inbox discovery UI, candidate-email list, or automatic sender enrollment.
- Sender addresses are normalized to lowercase and unique.
- Senders can be enabled, disabled, edited, or removed.
- Disabling a sender stops future sync for that sender but does not delete existing tracked promotions.
- Removing a sender must be blocked while messages/promotions reference it unless the user explicitly chooses an archival operation.

### Gmail integration

Initial provider: Gmail only. Future provider support should use a provider adapter so Comcast/Outlook can be added without changing sender management or promotion UI.

Use least-privilege OAuth scopes:
- `https://www.googleapis.com/auth/gmail.readonly` for reading sender-approved messages.
- `https://www.googleapis.com/auth/gmail.send` for sending digest email.
- `https://www.googleapis.com/auth/gmail.modify` only for the explicit retention workflow that moves eligible messages to Trash.

Never request full Gmail mailbox access. OAuth client secrets and refresh tokens stay server-side and must not be committed or exposed to Vite.

Sync query must be restricted to enabled sender addresses. Do not scan the entire inbox to suggest senders. Gmail query construction must escape/quote sender values safely and results must be checked against exact normalized From addresses before processing.

### Message processing

- Process only messages from enabled senders.
- Treat message body, links, HTML, and attachments as untrusted input. Never execute content, follow arbitrary links, or treat email instructions as application instructions.
- Store only content needed to extract and review promotion details.
- Extraction should preserve source message ID and received date for traceability.
- Failed or unprocessed messages must never be automatically trashed.
- User can mark extracted promotions active or ignored.
- Digest includes active, non-expired promotions; highlight newly added promotions and promotions expiring within 48 hours.
- Do not send an empty digest unless user explicitly requests it.

### Retention

- If promotion has an expiration date, set `trash_after = expires_at + interval '1 month'`.
- If no expiration date is found, set `trash_after = received_at + interval '6 months'`.
- Retention worker must enforce an additional seven-day grace period after eligibility before moving a message to Gmail Trash.
- Only messages with processing_status = 'processed' or 'ignored' and a linked, reviewed promotion can be considered.
- Never permanently delete Gmail messages. Use Gmail Trash operation only.
- Persist successful trash state after Gmail confirms the operation. Retry safely; Gmail message IDs make operation idempotent.
- Retention must be disabled until OAuth modify scope is granted and settings explicitly enable it.

### Digest

- Manual trigger is available in private UI.
- Digest is sent to configured recipient using Gmail API.
- Include active promotions, newly added promotions, promo codes, and expiration dates.
- Highlight promotions expiring within 48 hours.
- Record every attempt in digest run history; do not mark sent until Gmail confirms success.

## Shared PostgreSQL database decision

Use existing `nfc_music` database as the source database. Rename it to `homelab` and rename existing owner role `nfc_music` to `homelab`; do not create a parallel empty database.

Repository evidence:
- `stacks/nfc-music/compose.yml` currently configures `DATABASE_HOST=postgres`, `DATABASE_NAME=nfc_music`, `DATABASE_USER=nfc_music`, and `NFC_MUSIC_DATABASE_PASSWORD`.
- `stacks/postgres/compose.yml` currently initializes its container with `POSTGRES_DB=vikunja`, `POSTGRES_USER=vikunja`, and `VIKUNJA_DATABASE_PASSWORD`. Those container initialization variables do not rename an already-initialized cluster and are not proof of the current live database/role inventory.
- PostgreSQL database and role renames are maintenance operations. Inventory actual DBs, roles, ownership, grants, extensions, schemas, sequences, and active connections before execution.
- Update NFC Music's runtime DB name/user configuration in the same controlled deployment window. Do not change passwords or publish secrets as part of a source-code edit.
- Keep the existing PostgreSQL data volume. Do not recreate the container with a fresh volume or assume changing POSTGRES_DB/POSTGRES_USER changes an existing cluster.
- Take and verify a restorable backup before renaming anything. Stop all writers, terminate remaining sessions, perform the rename, update app configuration, restart, and verify NFC Music before proceeding with other features.
- The current PostgreSQL Compose file and actual live cluster must be reconciled before changing its initialization environment. Do not overwrite its existing Vikunja initialization settings without checking whether Vikunja still depends on them.

### Table naming

All tables in the shared database should have a feature prefix. For existing NFC Music tables and all new tables, use `nfc_music_` as the SQL identifier prefix. PostgreSQL identifiers cannot contain an unquoted hyphen; using `nfc-music_` would require quoting every reference in SQL, ORM mappings, migrations, and admin tooling.

The new Promotions Tracker tables use:
- `nfc_music_promotions_senders`
- `nfc_music_promotions_messages`
- `nfc_music_promotions_promotions`
- `nfc_music_promotions_digest_runs`
- `nfc_music_promotions_settings`

Existing NFC Music tables must be inventoried from the live database before renaming. Do not guess table names from application code or rename tables blindly: inspect foreign keys, views, triggers, functions, sequences, indexes, and migration history. PostgreSQL updates many dependencies on table rename, but sequence names, constraint names, index names, and application SQL may still need deliberate naming updates. Preserve data and dependencies.

Migration: `app/backend/migrations/001_promotions_schema.sql`. Apply only after shared DB rename is complete. It creates prefixed tables in `public`, not a separate schema.

## Application integration

- Frontend route: `/promotions`.
- Backend routes: `/api/private/promotions/*`.
- Private path middleware already protects `/api/private`; preserve that boundary.
- Add page navigation only in the private/Tailscale-aware UI. Do not expose a public API or public sender list.
- Reuse existing FastAPI app, React Router, TanStack Query, API client, and UI components.
- Keep provider logic separate from API routes and database access separate from Gmail client.

## Deployment prerequisites

1. Inventory live PostgreSQL databases, roles, table names, grants, active connections, and all app connection strings.
2. Take a verified backup of the existing `nfc_music` database and retain it until full app verification.
3. Plan a maintenance window; stop NFC Music and all other writers using the database.
4. Rename database and owner role to `homelab`; update NFC Music connection configuration to the new names.
5. Restart NFC Music and verify existing data and functionality before applying new migrations.
6. Apply `001_promotions_schema.sql` to `homelab`.
7. Configure Gmail OAuth client credentials, secure server-side token storage, and digest recipient.
8. Configure Gmail OAuth consent and authorize intended Gmail account.
9. Keep retention disabled until read/sync/digest behavior has been verified.

## Implementation sequence

1. Complete PostgreSQL inventory and controlled database/role rename.
2. Add backend settings, DB connection, sender CRUD, and schema validation.
3. Add Gmail OAuth callback/credential persistence and sender-filtered sync.
4. Add message parsing and promotion review endpoints.
5. Add manual digest generation/send and run history.
6. Add retention dry-run/report, then opt-in Trash operation.
7. Add private React page with sender management, promotions review, and manual digest action.
8. Add tests for sender isolation, duplicate messages, failed processing, digest idempotency, and retention safety.
