#!/usr/bin/env bash
# Start (or restart) the Alfresco Search Services (Solr 6) container.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/_env.sh"

docker rm -f loftux-solr6 >/dev/null 2>&1 || true
docker run -d \
    --name loftux-solr6 \
    --network "$NET" --network-alias solr6 \
    -e SOLR_ALFRESCO_HOST=alfresco \
    -e SOLR_ALFRESCO_PORT=8080 \
    -e SOLR_SOLR_HOST=solr6 \
    -e SOLR_SOLR_PORT=8983 \
    -e SOLR_CREATE_ALFRESCO_DEFAULTS=alfresco,archive \
    -e ALFRESCO_SECURE_COMMS=secret \
    -e JAVA_TOOL_OPTIONS="-Dalfresco.secureComms.secret=${SOLR_SHARED_SECRET}" \
    -p 8083:8983 \
    -v loftux-solr-data:/opt/alfresco-search-services/data \
    "alfresco/alfresco-search-services:${SEARCH_VERSION}"
echo "solr6 started."
