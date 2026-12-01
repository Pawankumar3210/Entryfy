#!/usr/bin/env bash
# Local throwaway Postgres 16 for development/testing ONLY (port 54322, db "entryfy_test").
# Usage: scripts/local-stack/db.sh start|stop|reset|psql
set -euo pipefail
PGBIN=$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)
DATA=${ENTRYFY_PGDATA:-/var/lib/postgresql/entryfy-data}
PORT=${ENTRYFY_PGPORT:-54322}
DB=entryfy_test
run() { if [ "$(id -u)" = "0" ]; then su postgres -c "$*"; else bash -c "$*"; fi; }
case "${1:-start}" in
  start)
    if [ ! -d "$DATA" ]; then
      mkdir -p "$DATA"; chown postgres "$DATA" 2>/dev/null || true
      run "$PGBIN/initdb -D $DATA -A trust -E UTF8 >/dev/null"
    fi
    run "$PGBIN/pg_ctl -D $DATA -o '-p $PORT -k /tmp -c listen_addresses=127.0.0.1 -c max_connections=200 -c fsync=off' -l $DATA/server.log -w start" || true
    run "$PGBIN/psql -h 127.0.0.1 -p $PORT -d postgres -tc \"select 1 from pg_database where datname='$DB'\" | grep -q 1 || $PGBIN/createdb -h 127.0.0.1 -p $PORT $DB"
    echo "postgres://postgres@127.0.0.1:$PORT/$DB" ;;
  stop) run "$PGBIN/pg_ctl -D $DATA -m fast stop" ;;
  reset)
    run "$PGBIN/psql -h 127.0.0.1 -p $PORT -d postgres -c 'drop database if exists $DB with (force)'"
    run "$PGBIN/createdb -h 127.0.0.1 -p $PORT $DB" ;;
  psql) shift; "$PGBIN/psql" -h 127.0.0.1 -p $PORT -U postgres -d $DB "$@" ;;
esac
