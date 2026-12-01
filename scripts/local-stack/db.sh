#!/usr/bin/env bash
# Local throwaway Postgres 16 for development/testing ONLY (port 54322, db "entryfy_test").
# Uses host PostgreSQL binaries when available, otherwise falls back to a Docker container.
# Usage: scripts/local-stack/db.sh start|stop|reset|psql
set -euo pipefail
PGBIN=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)
DATA=${ENTRYFY_PGDATA:-/var/lib/postgresql/entryfy-data}
PORT=${ENTRYFY_PGPORT:-54322}
DB=entryfy_test
CONTAINER=${ENTRYFY_PGCONTAINER:-entryfy-postgres}
run() { if [ "$(id -u)" = "0" ]; then su postgres -c "$*"; else bash -c "$*"; fi; }
have_host_pg() { [ -n "$PGBIN" ] && [ -x "$PGBIN/initdb" ]; }
have_docker() { command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; }
docker_psql() { docker exec "$CONTAINER" psql -U postgres -h 127.0.0.1 "$@"; }
case "${1:-start}" in
  start)
    if have_host_pg; then
      if [ ! -d "$DATA" ]; then
        mkdir -p "$DATA"; chown postgres "$DATA" 2>/dev/null || true
        run "$PGBIN/initdb -D $DATA -A trust -E UTF8 >/dev/null"
      fi
      run "$PGBIN/pg_ctl -D $DATA -o '-p $PORT -k /tmp -c listen_addresses=127.0.0.1 -c max_connections=200 -c fsync=off' -l $DATA/server.log -w start" || true
      LOCAL_ROLE=$([ "$(id -u)" = "0" ] && echo postgres || id -un)
      run "$PGBIN/psql -h 127.0.0.1 -p $PORT -d postgres -tAc \"select 1 from pg_roles where rolname='postgres'\" | grep -q 1 || $PGBIN/createuser -h 127.0.0.1 -p $PORT -U $LOCAL_ROLE -s postgres"
      run "$PGBIN/psql -h 127.0.0.1 -p $PORT -d postgres -tc \"select 1 from pg_database where datname='$DB'\" | grep -q 1 || $PGBIN/createdb -h 127.0.0.1 -p $PORT $DB"
    elif have_docker; then
      if ! docker inspect "$CONTAINER" >/dev/null 2>&1; then
        docker run -d --name "$CONTAINER" \
          -e POSTGRES_HOST_AUTH_METHOD=trust -e POSTGRES_USER=postgres -e POSTGRES_DB=postgres \
          -p "127.0.0.1:$PORT:5432" postgres:16 >/dev/null
      elif [ "$(docker inspect -f '{{.State.Running}}' "$CONTAINER")" != "true" ]; then
        docker start "$CONTAINER" >/dev/null
      fi
      for _ in $(seq 1 120); do
        docker exec "$CONTAINER" pg_isready -U postgres -h 127.0.0.1 >/dev/null 2>&1 && break
        sleep 0.5
      done
      docker_psql -d postgres -tAc "select 1 from pg_database where datname='$DB'" | grep -q 1 \
        || docker exec "$CONTAINER" createdb -U postgres -h 127.0.0.1 "$DB"
    else
      echo "No local PostgreSQL binaries and no usable Docker daemon. Install PostgreSQL 16 or start Docker." >&2
      exit 1
    fi
    echo "postgres://postgres@127.0.0.1:$PORT/$DB" ;;
  stop)
    if have_host_pg; then run "$PGBIN/pg_ctl -D $DATA -m fast stop"
    elif have_docker && docker inspect "$CONTAINER" >/dev/null 2>&1; then docker stop "$CONTAINER" >/dev/null
    fi ;;
  reset)
    if have_host_pg; then
      run "$PGBIN/psql -h 127.0.0.1 -p $PORT -d postgres -c 'drop database if exists $DB with (force)'"
      run "$PGBIN/createdb -h 127.0.0.1 -p $PORT $DB"
    elif have_docker; then
      docker_psql -d postgres -c "drop database if exists $DB with (force)"
      docker exec "$CONTAINER" createdb -U postgres -h 127.0.0.1 "$DB"
    else
      echo "PostgreSQL is not available (no host binaries, no Docker)." >&2; exit 1
    fi ;;
  psql)
    shift
    if have_host_pg; then "$PGBIN/psql" -h 127.0.0.1 -p $PORT -U postgres -d $DB "$@"
    elif have_docker; then docker_psql -d "$DB" "$@"
    else echo "PostgreSQL is not available (no host binaries, no Docker)." >&2; exit 1
    fi ;;
esac
