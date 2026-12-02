#!/usr/bin/env bash
# Start (or restart) the web client (nginx + client-next build) container.
# Re-running this script recreates ONLY this container.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/_env.sh"

docker rm -f loftux-client >/dev/null 2>&1 || true
docker run -d \
    --name loftux-client \
    --network "$NET" --network-alias client \
    -p "${CLIENT_PORT}:80" \
    -e ALFRESCO_UPSTREAM=alfresco:8080 \
    "${CLIENT_IMAGE}:${IMAGE_TAG}"
echo "client started -> http://localhost:${CLIENT_PORT}"
