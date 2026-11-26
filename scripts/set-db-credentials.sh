#!/usr/bin/env bash
# =============================================================================
# scripts/set-db-credentials.sh
#
# Stores the Supabase database connection string in the gitignored root .env
# WITHOUT echoing it: the password is typed into a hidden prompt, never printed,
# never passed as a command-line argument (so it stays out of shell history and
# out of any process list).
#
# Where to get the value:
#   Supabase Dashboard -> Project Settings -> Database -> Connection string
#   -> "Session pooler" (port 5432) -> copy the URI.
#   It looks like:
#   postgresql://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres
#
# If your password contains characters like @ : / ? #, use the value the
# dashboard already percent-encodes for you.
#
# Usage: npm run db:credentials
# =============================================================================

set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
env_file="$repo_root/.env"

if [[ ! -f "$env_file" ]]; then
  echo "error: $env_file does not exist. Run: cp .env.example .env" >&2
  exit 1
fi

echo "Paste the Session pooler connection string (input is hidden), then press Enter."
echo "Leave it empty to abort."
printf 'SUPABASE_DB_URL: '
IFS= read -r -s db_url || true
printf '\n'

if [[ -z "$db_url" ]]; then
  echo "Aborted. Nothing was changed."
  exit 1
fi

case "$db_url" in
  postgresql://* | postgres://*) ;;
  *)
    echo "error: the value must start with postgresql:// or postgres://" >&2
    exit 1
    ;;
esac

if [[ "$db_url" != *"@"* ]]; then
  echo "error: that does not look like a connection URI (missing user@host)" >&2
  exit 1
fi

db_url="${db_url%\"}"
db_url="${db_url#\"}"
db_url="${db_url%\'}"
db_url="${db_url#\'}"

tmp_file="$(mktemp)"
trap 'rm -f "$tmp_file"' EXIT

# Pass the value through the environment so it never appears in the argv of
# awk/grep (visible to other local users via ps).
export SPENDWISE_DB_URL="$db_url"

if grep -q '^SUPABASE_DB_URL=' "$env_file"; then
  awk '
    /^SUPABASE_DB_URL=/ { print "SUPABASE_DB_URL=" ENVIRON["SPENDWISE_DB_URL"]; next }
    { print }
  ' "$env_file" > "$tmp_file"
else
  cat "$env_file" > "$tmp_file"
  printf '\nSUPABASE_DB_URL=%s\n' "$SPENDWISE_DB_URL" >> "$tmp_file"
fi

cat "$tmp_file" > "$env_file"
chmod 600 "$env_file"
unset SPENDWISE_DB_URL

echo "Saved to .env (permissions 600, gitignored). The value was not printed."
echo "Next: npm run db:push:url"
