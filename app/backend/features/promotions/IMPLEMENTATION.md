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

## Shared PostgreSQL architecture

Use existing PostgreSQL instance and existing Vikunja database as source. Rename existing database `vikunja` to `homelab`; rename existing owner role `vikunja` to `homelab`. Do not create a new database or PostgreSQL container.

Target layout:

- Database: `homelab`
- Shared DB owner/login role: `homelab` (subject to confirming current role ownership and dependencies)
- Vikunja tables: schema `vikunja`, e.g. `vikunja.tasks`, `vikunja.projects`
- NFC Music tables: schema `nfc_music`
- Promotions Tracker tables: schema `promotions`
- Future feature tables: one schema per feature

The schema name is a PostgreSQL namespace, not a textual prefix added to every table name. Prefer `vikunja.tasks` over a table named `vikunja_tasks`. Keep table names native to each application.

### Vikunja migration

A guarded migration script is available at `scripts/postgres/rename-vikunja-to-homelab.sh` on the `promotions-tracker` branch.

Run its read-only inventory first:

```bash
chmod +x scripts/postgres/rename-vikunja-to-homelab.sh
./scripts/postgres/rename-vikunja-to-homelab.sh --check
```

After testing against a restored backup, stopping Vikunja and all other database writers, and confirming the deployed Vikunja version supports a custom schema, execute with a temporary migration-admin password:

```bash
MIGRATION_ADMIN_PASSWORD='use-a-unique-temporary-password' \
  ./scripts/postgres/rename-vikunja-to-homelab.sh --execute
```

The script creates a globals dump and custom-format database dump inside the PostgreSQL container's mounted data directory. It moves non-extension tables, views, materialized views, foreign tables, standalone sequences, functions, and procedures into `vikunja`; table-owned sequences move with their tables. It deliberately leaves custom types, aggregates, and extension-owned objects for manual review. It does not update Compose or Vikunja application settings, and it does not configure a schema search path.

The current `stacks/postgres/compose.yml` initializes a new cluster with `POSTGRES_DB=vikunja` and `POSTGRES_USER=vikunja`. These variables only initialize an empty data directory; editing them does not rename objects in an existing PostgreSQL cluster.

Before moving existing Vikunja tables:
1. Confirm actual live databases, roles, owners, grants, extensions, schemas, tables, sequences, views, functions, types, and active connections.
2. Take a verified, restorable backup.
3. Stop Vikunja and every other writer.
4. Rename database and owner role in a controlled maintenance window. PostgreSQL database rename requires connecting to a different database; role rename requires checking ownership, grants, memberships, and dependencies.
5. Create schema `vikunja`, transfer ownership appropriately, then move Vikunja objects from `public` into `vikunja`. Do not assume table names or move objects belonging to extensions.
6. Configure Vikunja's PostgreSQL search path/schema behavior to use `vikunja`. Verify compatibility with the exact deployed Vikunja version before changing its connection configuration; its migration system may assume `public`.
7. Update Compose environment values for future cluster initialization to `homelab` / `homelab`, while preserving the existing volume. Do not recreate or initialize a fresh data directory.
8. Start Vikunja and verify reads, writes, migrations, background jobs, and backups before proceeding.

Do not blindly run a dynamic "move every public table" script. Inventory objects first, because PostgreSQL extensions and unrelated application objects may also reside in `public`. Preserve foreign keys, sequences, views, triggers, functions, grants, and migration history. Test the full procedure on a restored backup before production.

### Other feature schemas

NFC Music currently has a separate `nfc_music` database configuration. Its migration into `homelab` is a separate step: inventory its tables and dependencies, move them into schema `nfc_music`, update its DB name/schema/search_path and role grants, then validate the app. Do not conflate this with the Vikunja database rename.

Promotions Tracker migration creates schema `promotions` and native table names inside it. Apply only after the shared database is ready.

## Application integration

- Frontend route: `/promotions`.
- Backend routes: `/api/private/promotions/*`.
- Private path middleware already protects `/api/private`; preserve that boundary.
- Add page navigation only in the private/Tailscale-aware UI. Do not expose a public API or public sender list.
- Reuse existing FastAPI app, React Router, TanStack Query, API client, and UI components.
- Keep provider logic separate from API routes and database access separate from Gmail client.

## Deployment prerequisites

1. Inventory and back up existing Vikunja PostgreSQL database and role.
2. Test database/role rename and schema move against restored backup.
3. Schedule maintenance, stop writers, perform rename and move objects into `vikunja`.
4. Update Vikunja configuration and validate it before migrating other apps.
5. Migrate NFC Music into `nfc_music` schema as a separately verified operation.
6. Apply `app/backend/migrations/001_promotions_schema.sql` to database `homelab`.
7. Configure Promotions Tracker DB access, Gmail OAuth credentials, secure server-side token storage, and digest recipient.
8. Keep Gmail retention disabled until sync and digest behavior are verified.

## Implementation sequence

1. Complete PostgreSQL inventory and maintenance migration plan.
2. Provision schema-specific permissions and configure app DB connections/search paths.
3. Add backend DB connection and sender CRUD.
4. Add Gmail OAuth callback/credential persistence and sender-filtered sync.
5. Add message parsing and promotion review endpoints.
6. Add manual digest generation/send and run history.
7. Add retention dry-run/report, then opt-in Trash operation.
8. Add private React page with sender management, promotions review, and manual digest action.
9. Add tests for sender isolation, duplicate messages, failed processing, digest idempotency, and retention safety.
