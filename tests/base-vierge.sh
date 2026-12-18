#!/bin/sh
# Reconstruit une base vierge sur un PostgreSQL local (16 ou plus) pour vérifier les scripts SQL :
# schéma initial puis migrations dans l'ordre de leur numéro. Les éléments propres à Supabase
# (auth, stockage, cron, net) sont simulés par tests/supabase-simule.sql.
# Usage : PGURL=postgres://postgres@localhost:5432 sh tests/base-vierge.sh
set -e
cd "$(dirname "$0")/.."
PGURL=${PGURL:-postgres://postgres@localhost:5432}
psql "$PGURL/postgres" -qc "drop database if exists planning_test" -c "create database planning_test"
psql "$PGURL/planning_test" -q -f tests/supabase-simule.sql 2>&1 | grep -v "already exists" || true
for f in supabase/schema-initial.sql supabase/migrations/[0-9][0-9]_*.sql; do
  # les extensions pg_cron et pg_net n'existent que chez Supabase : elles sont simulées
  sed -e 's/create extension if not exists pg_cron;//' -e 's/create extension if not exists pg_net;//' "$f" |
    psql "$PGURL/planning_test" -q -v ON_ERROR_STOP=1 >/dev/null
  echo "ok  $f"
done
echo "Base reconstruite sans erreur."
