#!/usr/bin/env bash
# Start (or restart) the Alfresco Share container using the CUSTOM image.
# Re-running this script recreates ONLY this container.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/_env.sh"

docker rm -f loftux-share >/dev/null 2>&1 || true
docker run -d \
    --name loftux-share \
    --network "$NET" --network-alias share \
    -p 8081:8080 \
    -e CSRF_FILTER_ORIGIN=http://localhost:8081 \
    -e CSRF_FILTER_REFERER="http://localhost:8081/share/.*" \
    -e REPO_HOST=alfresco \
    -e REPO_PORT=8080 \
    -e JAVA_OPTS="-XX:MinRAMPercentage=50 -XX:MaxRAMPercentage=80 -Dalfresco.host=localhost -Dalfresco.port=${HTTP_PORT} -Dalfresco.context=alfresco -Dalfresco.protocol=http" \
    "${SHARE_IMAGE}:${IMAGE_TAG}"
echo "share started -> http://localhost:8081/share"
