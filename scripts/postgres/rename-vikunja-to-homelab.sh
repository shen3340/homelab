#!/usr/bin/env bash
set -Eeuo pipefail

# Guarded migration: rename database/owner role vikunja to homelab and move
# non-extension tables, views, sequences, and routines into schema vikunja.
# Default is read-only. Run with --execute only after testing a restored backup.
# Required for --execute: MIGRATION_ADMIN_PASSWORD
# Optional: POSTGRES_CONTAINER (default postgres), BACKUP_DIR.

CONTAINER="${POSTGRES_CONTAINER:-postgres}"
BACKUP_DIR="${BACKUP_DIR:-/var/lib/postgresql/backups}"
MODE="${1:---check}"
SOURCE_DB=vikunja
SOURCE_ROLE=vikunja
TARGET_DB=homelab
TARGET_ROLE=homelab
ADMIN_ROLE=homelab_migration_admin

die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }
log() { printf '\n==> %s\n' "$*"; }

[[ "$MODE" == --check || "$MODE" == --execute ]] || die "Usage: $0 [--check|--execute]"
command -v docker >/dev/null 2>&1 || die "docker CLI not found"
docker inspect "$CONTAINER" >/dev/null 2>&1 || die "Container $CONTAINER not found"
psql_source() { docker exec -i "$CONTAINER" psql -X -v ON_ERROR_STOP=1 -U "$SOURCE_ROLE" -d postgres "$@"; }
psql_admin() { docker exec -i "$CONTAINER" psql -X -v ON_ERROR_STOP=1 -U "$ADMIN_ROLE" -d postgres "$@"; }

log "Preflight"
docker exec "$CONTAINER" pg_isready -U "$SOURCE_ROLE" -d postgres >/dev/null || die "PostgreSQL is not ready"
VIKUNJA_STATE="$(docker inspect -f '{{.State.Running}}' vikunja 2>/dev/null || printf unknown)"
[[ "$VIKUNJA_STATE" != true ]] || die "Vikunja container is running. Stop it and all other database writers."

psql_source -Atqc "SELECT 1 FROM pg_database WHERE datname='$SOURCE_DB'" | grep -qx 1 || die "Source database missing"
psql_source -Atqc "SELECT 1 FROM pg_roles WHERE rolname='$SOURCE_ROLE'" | grep -qx 1 || die "Source role missing"
[[ -z "$(psql_source -Atqc "SELECT 1 FROM pg_database WHERE datname='$TARGET_DB'")" ]] || die "Target database already exists"
[[ -z "$(psql_source -Atqc "SELECT 1 FROM pg_roles WHERE rolname='$TARGET_ROLE'")" ]] || die "Target role already exists"

log "Review public objects"
docker exec "$CONTAINER" psql -X -U "$SOURCE_ROLE" -d "$SOURCE_DB" -P pager=off -c "
SELECT 'table' AS kind, tablename AS name FROM pg_tables WHERE schemaname='public'
UNION ALL SELECT 'view', viewname FROM pg_views WHERE schemaname='public'
UNION ALL SELECT 'materialized view', matviewname FROM pg_matviews WHERE schemaname='public'
UNION ALL SELECT 'sequence', sequencename FROM pg_sequences WHERE schemaname='public'
ORDER BY 1,2;"
docker exec "$CONTAINER" psql -X -U "$SOURCE_ROLE" -d "$SOURCE_DB" -P pager=off -c "SELECT extname, extversion FROM pg_extension ORDER BY extname;"

if [[ "$MODE" == --check ]]; then
  cat <<'EOF'

Read-only preflight complete. No changes made.

Before --execute:
  1. Test on a restored backup and verify restore works.
  2. Confirm all non-extension objects in public belong to Vikunja.
  3. Confirm deployed Vikunja version supports a non-public schema; this script
     does not configure application search_path or migration behavior.
  4. Stop all other applications/jobs writing to this PostgreSQL cluster.
  5. Set MIGRATION_ADMIN_PASSWORD.
EOF
  exit 0
fi

[[ -n "${MIGRATION_ADMIN_PASSWORD:-}" ]] || die "Set MIGRATION_ADMIN_PASSWORD before --execute"
[[ -z "$(psql_source -Atqc "SELECT 1 FROM pg_roles WHERE rolname='$ADMIN_ROLE'")" ]] || die "Temporary admin role already exists"

log "Create and verify logical backups"
docker exec "$CONTAINER" mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
GLOBALS_FILE="$BACKUP_DIR/globals-$STAMP.sql"
DUMP_FILE="$BACKUP_DIR/$SOURCE_DB-$STAMP.dump"
docker exec "$CONTAINER" pg_dumpall -U "$SOURCE_ROLE" --globals-only > "/tmp/globals-$STAMP.sql"
docker cp "/tmp/globals-$STAMP.sql" "$CONTAINER:$GLOBALS_FILE"
rm -f "/tmp/globals-$STAMP.sql"
docker exec "$CONTAINER" pg_dump -U "$SOURCE_ROLE" -Fc -d "$SOURCE_DB" -f "$DUMP_FILE"
docker exec "$CONTAINER" pg_restore --list "$DUMP_FILE" >/dev/null
docker exec "$CONTAINER" test -s "$GLOBALS_FILE" || die "Globals backup empty"
docker exec "$CONTAINER" test -s "$DUMP_FILE" || die "Database backup empty"
log "Verified backups: $GLOBALS_FILE ; $DUMP_FILE"

log "Create temporary superuser (needed because PostgreSQL cannot rename current login role)"
psql_source -v admin_password="$MIGRATION_ADMIN_PASSWORD" <<'SQL'
CREATE ROLE homelab_migration_admin WITH LOGIN SUPERUSER PASSWORD :'admin_password';
SQL

log "Rename database and login role"
psql_admin <<'SQL'
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE datname='vikunja' AND pid <> pg_backend_pid();
ALTER DATABASE vikunja RENAME TO homelab;
ALTER ROLE vikunja RENAME TO homelab;
ALTER DATABASE homelab OWNER TO homelab;
SQL

log "Move non-extension application relations and routines into schema vikunja"
docker exec -i "$CONTAINER" psql -X -v ON_ERROR_STOP=1 -U "$ADMIN_ROLE" -d "$TARGET_DB" <<'SQL'
CREATE SCHEMA vikunja AUTHORIZATION homelab;

DO $move_relations$
DECLARE obj record;
DECLARE stmt text;
BEGIN
  FOR obj IN
    SELECT c.relkind, c.relname
    FROM pg_class c
    JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','f','S')
      AND (c.relkind <> 'S' OR NOT EXISTS (
        SELECT 1 FROM pg_depend owned
        WHERE owned.classid='pg_class'::regclass AND owned.objid=c.oid
          AND owned.refclassid='pg_class'::regclass AND owned.deptype IN ('a','i')
      ))
      AND NOT EXISTS (
        SELECT 1 FROM pg_depend d
        JOIN pg_extension e ON e.oid=d.refobjid
        WHERE d.classid='pg_class'::regclass AND d.objid=c.oid
          AND d.refclassid='pg_extension'::regclass AND d.deptype='e'
      )
    ORDER BY CASE c.relkind WHEN 'S' THEN 3 ELSE 1 END
  LOOP
    stmt := CASE obj.relkind
      WHEN 'r' THEN format('ALTER TABLE public.%I SET SCHEMA vikunja',obj.relname)
      WHEN 'p' THEN format('ALTER TABLE public.%I SET SCHEMA vikunja',obj.relname)
      WHEN 'v' THEN format('ALTER VIEW public.%I SET SCHEMA vikunja',obj.relname)
      WHEN 'm' THEN format('ALTER MATERIALIZED VIEW public.%I SET SCHEMA vikunja',obj.relname)
      WHEN 'f' THEN format('ALTER FOREIGN TABLE public.%I SET SCHEMA vikunja',obj.relname)
      WHEN 'S' THEN format('ALTER SEQUENCE public.%I SET SCHEMA vikunja',obj.relname)
    END;
    EXECUTE stmt;
  END LOOP;
END
$move_relations$;

DO $move_routines$
DECLARE obj record;
BEGIN
  FOR obj IN
    SELECT p.oid::regprocedure AS signature, p.prokind
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.prokind IN ('f','p')
      AND NOT EXISTS (
        SELECT 1 FROM pg_depend d
        JOIN pg_extension e ON e.oid=d.refobjid
        WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid
          AND d.refclassid='pg_extension'::regclass AND d.deptype='e'
      )
  LOOP
    IF obj.prokind='p' THEN
      EXECUTE format('ALTER PROCEDURE %s SET SCHEMA vikunja',obj.signature);
    ELSE
      EXECUTE format('ALTER FUNCTION %s SET SCHEMA vikunja',obj.signature);
    END IF;
  END LOOP;
END
$move_routines$;

ALTER SCHEMA vikunja OWNER TO homelab;

SELECT 'remaining relation' AS object_type,c.relkind::text AS kind,c.relname AS name
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public'
UNION ALL
SELECT 'remaining routine',p.prokind::text,p.proname
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'
ORDER BY 1,2,3;
SQL

log "Drop temporary migration role"
docker exec "$CONTAINER" psql -X -v ON_ERROR_STOP=1 -U "$TARGET_ROLE" -d postgres -c "DROP ROLE $ADMIN_ROLE;"

cat <<EOF

Migration completed.
Database: homelab
Login/owner: homelab
Vikunja schema: vikunja
Backups: $GLOBALS_FILE ; $DUMP_FILE

Next:
  - Update Vikunja database/user settings to homelab/homelab.
  - Configure schema/search_path only after verifying compatibility with the
    exact deployed Vikunja version. Do not assume custom-schema support.
  - Validate reads, writes, migrations, jobs, and backup restore before restart.
  - Update Compose initialization variables for future empty clusters; changing
    POSTGRES_DB/POSTGRES_USER does not rename objects in an existing volume.
  - Review any remaining public objects, including custom types and aggregates.
EOF
