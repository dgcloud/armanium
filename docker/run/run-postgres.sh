#!/usr/bin/env bash
# Start (or restart) the PostgreSQL container.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/_env.sh"

docker rm -f loftux-postgres >/dev/null 2>&1 || true
docker run -d \
    --name loftux-postgres \
    --network "$NET" --network-alias postgres \
    -e POSTGRES_USER=alfresco \
    -e POSTGRES_PASSWORD=alfresco \
    -e POSTGRES_DB=alfresco \
    -p 5432:5432 \
    -v loftux-postgres-data:/var/lib/postgresql/data \
    "postgres:${POSTGRES_VERSION}" \
    postgres -c max_connections=300 -c log_min_messages=LOG
echo "postgres started."
