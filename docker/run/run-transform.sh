#!/usr/bin/env bash
# Start (or restart) the Transform Core (AIO) container.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/_env.sh"

docker rm -f loftux-transform >/dev/null 2>&1 || true
docker run -d \
    --name loftux-transform \
    --network "$NET" --network-alias transform-core-aio \
    -e JAVA_OPTS="-XX:MinRAMPercentage=50 -XX:MaxRAMPercentage=80" \
    -p 8090:8090 \
    "alfresco/alfresco-transform-core-aio:${TRANSFORM_VERSION}"
echo "transform-core-aio started."
