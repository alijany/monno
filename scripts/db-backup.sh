#!/usr/bin/env bash
# Export or import a devcontainer snapshot: the core-api Postgres database plus
# every object in its RustFS (S3) bucket, bundled into one .tar.gz that can be
# handed to a teammate.
#
#   scripts/db-backup.sh export [name]       -> backups/<name>.tar.gz
#   scripts/db-backup.sh import <archive> [-y]
#
# Import REPLACES the local database and bucket contents. Archives are not
# sanitized: they contain whatever is in your local data, tokens included.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="$ROOT_DIR/apps/core-api/.env"
BACKUP_DIR="$ROOT_DIR/backups"

die() { echo "Error: $*" >&2; exit 1; }

# Reads KEY from the environment, else apps/core-api/.env (stripping quotes),
# matching how db-backup-media.mjs resolves its S3 settings.
env_value() {
  local value="${!1:-}"
  if [ -n "$value" ]; then echo "$value"; return; fi
  value=$(grep -E "^$1=" "$ENV_FILE" 2>/dev/null | tail -1 | cut -d= -f2-) || true
  value="${value%\"}"; value="${value#\"}"
  value="${value%\'}"; value="${value#\'}"
  echo "${value:-$2}"
}

DB_USER="$(env_value POSTGRES_USER postgres)"
DB_PASS="$(env_value POSTGRES_PASSWORD pass123)"
DB_NAME="$(env_value POSTGRES_DB app)"

# The app container shares the db container's network namespace, so our
# hostname is the db container's ID. Fall back to a label search for shells
# running elsewhere; DB_CONTAINER overrides both.
find_db_container() {
  if [ -n "${DB_CONTAINER:-}" ]; then echo "$DB_CONTAINER"; return; fi
  local service
  service=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.service"}}' "$(hostname)" 2>/dev/null || true)
  if [ "$service" = "db" ]; then hostname; return; fi
  local matches
  matches=$(docker ps -q --filter "label=com.docker.compose.service=db" --filter "status=running")
  [ "$(echo "$matches" | grep -c .)" -eq 1 ] \
    || die "cannot identify the devcontainer 'db' container; set DB_CONTAINER=<name>."
  echo "$matches"
}

run_psql() {
  docker exec -e PGPASSWORD="$DB_PASS" "$DB" psql -v ON_ERROR_STOP=1 -q -U "$DB_USER" -d postgres -c "$1" >/dev/null
}

export_snapshot() {
  local name="${1:-$DB_NAME-$(date +%Y-%m-%d_%H%M)-$(git -C "$ROOT_DIR" rev-parse --short HEAD 2>/dev/null || echo nogit)}"
  local archive="$BACKUP_DIR/$name.tar.gz"
  [ -e "$archive" ] && die "$archive already exists."

  echo "Dumping database '$DB_NAME'..."
  docker exec -e PGPASSWORD="$DB_PASS" "$DB" \
    pg_dump -U "$DB_USER" -d "$DB_NAME" -Fc --no-owner --no-acl > "$WORK/db.dump"

  echo "Downloading media..."
  node "$SCRIPT_DIR/db-backup-media.mjs" download "$WORK/media"

  cat > "$WORK/meta.txt" <<EOF
created: $(date -u +%Y-%m-%dT%H:%M:%SZ)
commit: $(git -C "$ROOT_DIR" rev-parse HEAD 2>/dev/null || echo unknown)
branch: $(git -C "$ROOT_DIR" rev-parse --abbrev-ref HEAD 2>/dev/null || echo unknown)
database: $DB_NAME
EOF

  mkdir -p "$BACKUP_DIR"
  tar -czf "$archive" -C "$WORK" meta.txt db.dump media
  echo ""
  echo "Done — $archive ($(du -h "$archive" | cut -f1))"
}

import_snapshot() {
  local archive="${1:-}" assume_yes="${2:-}"
  [ -n "$archive" ] || die "usage: $0 import <archive.tar.gz> [-y]"
  [ -f "$archive" ] || die "$archive not found."

  tar -xzf "$archive" -C "$WORK"
  if [ ! -f "$WORK/db.dump" ] || [ ! -f "$WORK/media/manifest.json" ]; then
    die "$archive is not a db-backup archive."
  fi

  echo "Snapshot:"
  sed 's/^/  /' "$WORK/meta.txt"
  echo ""
  if [ "$assume_yes" != "-y" ]; then
    read -r -p "This REPLACES database '$DB_NAME' and all local media. Continue? [y/N] " answer
    [ "$answer" = "y" ] || [ "$answer" = "Y" ] || die "aborted."
  fi

  echo "Recreating database '$DB_NAME'..."
  run_psql "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$DB_NAME' AND pid <> pg_backend_pid();"
  run_psql "DROP DATABASE IF EXISTS \"$DB_NAME\";"
  run_psql "CREATE DATABASE \"$DB_NAME\";"

  echo "Restoring database..."
  docker exec -i -e PGPASSWORD="$DB_PASS" "$DB" \
    pg_restore -U "$DB_USER" -d "$DB_NAME" --no-owner --no-acl --exit-on-error < "$WORK/db.dump"

  echo "Uploading media..."
  node "$SCRIPT_DIR/db-backup-media.mjs" upload "$WORK/media"

  echo ""
  echo "Done — restart the API so it reconnects and applies any newer migrations."
}

command="${1:-}"
[ "$command" = "export" ] || [ "$command" = "import" ] \
  || die "usage: $0 export [name] | import <archive.tar.gz> [-y]"
shift

DB="$(find_db_container)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

if [ "$command" = "export" ]; then export_snapshot "$@"; else import_snapshot "$@"; fi
