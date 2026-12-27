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
- Record every attempt in `promotions.digest_runs`; do not mark sent until Gmail confirms success.

## Data model

All tables live in schema `promotions` inside shared database `homelab`. Do not create a dedicated PostgreSQL database or container.

Migration: `app/backend/migrations/001_promotions_schema.sql`.

- `senders`: manually maintained sender allowlist.
- `messages`: Gmail message identity, processing state, and retention state.
- `promotions`: normalized promotion details tied to one source message.
- `digest_runs`: manual digest send history.
- `settings`: provider/account and feature settings; never store OAuth secrets here in plaintext.

## Application integration

- Frontend route: `/promotions`.
- Backend routes: `/api/private/promotions/*`.
- Private path middleware already protects `/api/private`; preserve that boundary.
- Add page navigation only in the private/Tailscale-aware UI. Do not expose a public API or public sender list.
- Reuse existing FastAPI app, React Router, TanStack Query, API client, and UI components.
- Keep provider logic separate from API routes and database access separate from Gmail client.

## Deployment prerequisites

The current `stacks/postgres/compose.yml` initializes a `vikunja` database/user. It does not establish the shared `homelab` database or a Promotions Tracker DB role. Before deploying this migration:

1. Confirm the shared `homelab` database exists on the existing PostgreSQL server.
2. Create a dedicated least-privilege DB role for this app (schema usage + table DML; migration role can create/alter objects).
3. Grant that role access only to schema `promotions`.
4. Apply migration using an administrative/migration connection.
5. Configure app DB URL, Gmail OAuth client credentials, token storage path, and digest recipient as server-side secrets.
6. Configure Gmail OAuth consent and authorize the intended Gmail account.
7. Keep retention disabled until read/sync/digest behavior has been verified.

Do not modify the existing PostgreSQL container's initial database/user to add this feature. Existing stacks may depend on its current initialization settings.

## Implementation sequence

1. Provision DB role/schema and apply migration.
2. Add backend settings, DB connection, sender CRUD, and schema validation.
3. Add Gmail OAuth callback/credential persistence and sender-filtered sync.
4. Add message parsing and promotion review endpoints.
5. Add manual digest generation/send and run history.
6. Add retention dry-run/report, then opt-in Trash operation.
7. Add private React page with sender management, promotions review, and manual digest action.
8. Add tests for sender isolation, duplicate messages, failed processing, digest idempotency, and retention safety.
