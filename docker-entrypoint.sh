#!/bin/sh
# Volume-proof startup: named volumes inherit image ownership on standard
# Docker, but bind mounts (and some backends, e.g. Apple Containerization)
# mount root-owned. Start as root, fix /app/data ownership, drop to bun.
# Uses busybox su (always present on alpine) — no extra packages needed.
set -eu
if [ "$(id -u)" = '0' ]; then
  chown -R bun:bun /app/data
  # End su option parsing before passing through command arguments like -c.
  exec su -p -s /bin/sh -c 'exec "$0" "$@"' -- bun "$0" "$@"
fi

# Keep one-off commands independent of the database. A bare game image can
# still run the account-free demo, but a partial auth config must not do so.
if [ "$#" -eq 2 ] && [ "$1" = bun ] && [ "$2" = src/server.js ]; then
  if [ -n "${DATABASE_URL:-}${BETTER_AUTH_SECRET:-}${BETTER_AUTH_URL:-}" ]; then
    : "${DATABASE_URL:?Set DATABASE_URL to the internal PostgreSQL connection URL}"
    : "${BETTER_AUTH_SECRET:?Set BETTER_AUTH_SECRET to a random secret}"
    if [ -n "${BETTER_AUTH_URL:-}" ]; then
      export BETTER_AUTH_TRUSTED_ORIGINS="${BETTER_AUTH_TRUSTED_ORIGINS:-$BETTER_AUTH_URL}"
    fi
    bun src/db/migrate.js
  fi
fi
exec "$@"
