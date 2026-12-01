#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if ! command -v docker >/dev/null 2>&1; then
  echo "Database tests not run: Docker is required for the local Supabase Postgres image." >&2
  exit 2
fi
if ! docker info >/dev/null 2>&1; then
  echo "Database tests not run: the Docker daemon is unavailable. Start Docker and retry." >&2
  exit 2
fi

if [[ -x "$ROOT_DIR/node_modules/.bin/supabase" ]]; then
  CLI=("$ROOT_DIR/node_modules/.bin/supabase")
elif command -v supabase >/dev/null 2>&1; then
  CLI=("$(command -v supabase)")
else
  echo "Database tests not run: install the Supabase CLI dev dependency first." >&2
  exit 2
fi

PROJECT_ID="pregnancy-helper-tests"
STARTED_STACK=0
TMP_DIR="$(mktemp -d "${TMPDIR:-/tmp}/supabase-db-tests.XXXXXX")"

cleanup() {
  status=$?
  trap - EXIT INT TERM
  if [[ "$STARTED_STACK" -eq 1 ]]; then
    # Only remove volumes for the stack created by this invocation. Never use --all.
    if ! "${CLI[@]}" stop --project-id "$PROJECT_ID" --no-backup >/dev/null 2>&1; then
      echo "Warning: could not stop the test-created local Supabase stack." >&2
    fi
  fi
  rm -rf "$TMP_DIR"
  exit "$status"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# status and start print generated keys. Keep both completely out of the terminal.
if "${CLI[@]}" status >/dev/null 2>&1; then
  # A running stack can hold the developer's own rows. The suite only ever resets a
  # database it created itself, so a stack that was already up is a skip, not a target.
  echo "Database tests not run: a local Supabase stack is already running." >&2
  echo "Stop it first, then run the suite again: supabase stop --project-id $PROJECT_ID" >&2
  exit 2
fi

echo "Starting the isolated local Supabase database..."
if ! "${CLI[@]}" start \
  -x gotrue,realtime,storage-api,imgproxy,kong,mailpit,postgrest,postgres-meta,studio,edge-runtime,logflare,vector,supavisor \
  >"$TMP_DIR/start.log" 2>&1; then
  echo "Database tests not run: local Supabase startup failed." >&2
  if docker ps --format '{{.Names}}' | grep -q '^supabase_db_'; then
    echo "Another local Supabase stack is using the local ports; stop it and retry." >&2
  fi
  echo "Startup output was withheld because it may contain generated local credentials." >&2
  exit 1
fi
STARTED_STACK=1

# --local is explicit: this command cannot target a linked or production project.
echo "Resetting local-only project $PROJECT_ID from checked-in migrations..."
if ! "${CLI[@]}" db reset --local --no-seed --yes >"$TMP_DIR/reset.log" 2>&1; then
  echo "Database tests not run: local database reset failed." >&2
  echo "Reset output was withheld because it may contain a local connection string." >&2
  exit 1
fi

TESTS=(
  supabase/tests/001_rls_and_columns.test.sql
  supabase/tests/002_usage_constraints_and_deletion.test.sql
)

# TAP goes to stdout. CLI stderr is captured since connection diagnostics can include credentials.
if ! "${CLI[@]}" test db --local "${TESTS[@]}" 2>"$TMP_DIR/test-error.log"; then
  echo "Local database integration tests failed." >&2
  echo "CLI diagnostics were withheld because they may contain local credentials." >&2
  exit 1
fi

echo "Local database integration tests passed. Fixtures were rolled back."
