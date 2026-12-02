#!/usr/bin/env bash
# Start (or restart) the ActiveMQ container.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/_env.sh"

docker rm -f loftux-activemq >/dev/null 2>&1 || true
docker run -d \
    --name loftux-activemq \
    --network "$NET" --network-alias activemq \
    -p 8161:8161 -p 5672:5672 -p 61616:61616 -p 61613:61613 \
    "alfresco/alfresco-activemq:${ACTIVEMQ_VERSION}"
echo "activemq started."
