#!/usr/bin/env bash
# Runs every RLS test against the LOCAL Supabase DB. Each file runs in a transaction and rolls back.
# Usage: supabase/tests/run.sh   (expects a freshly reset DB: npx supabase db reset)
set -euo pipefail
cd "$(dirname "$0")"
db=$(docker ps --format '{{.Names}}' | grep '^supabase_db_' | head -1)
[ -n "$db" ] || { echo "local Supabase DB container not running"; exit 1; }
total=0
for f in rls_*.sql; do
  out=$(cat _helpers.sql "$f" | docker exec -i "$db" psql -U postgres -d postgres -q -t -v ON_ERROR_STOP=1 2>&1) || {
    echo "$out" | grep -E "PASS|FAIL|ERROR" | tail -5; echo "✗ $f FAILED"; exit 1; }
  n=$(echo "$out" | grep -c "PASS:" || true); total=$((total + n))
  echo "✓ $f: $n checks passed"
done
echo "All RLS tests passed ($total checks)"
