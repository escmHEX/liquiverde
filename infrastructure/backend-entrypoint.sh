#!/bin/sh
set -eu

if [ -z "${DATABASE_URL:-}" ]; then
  : "${POSTGRES_PASSWORD:?Set POSTGRES_PASSWORD or DATABASE_URL}"
  # URL-encode the password so delimiters remain part of the credential.
  DATABASE_URL="$(node -e 'const password = encodeURIComponent(process.env.POSTGRES_PASSWORD); process.stdout.write("postgresql://liquiverde:" + password + "@db:5432/liquiverde?schema=public&connection_limit=8&pool_timeout=2&connect_timeout=3&socket_timeout=4")')"
  export DATABASE_URL
fi

unset POSTGRES_PASSWORD
exec "$@"
