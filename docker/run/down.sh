#!/usr/bin/env bash
# Stop and remove all standalone containers (and the network).
# Named volumes are kept; add `docker volume rm loftux-*-data` to wipe data.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/_env.sh"

for c in loftux-client loftux-share loftux-alfresco loftux-solr6 loftux-transform loftux-activemq loftux-postgres; do
    if docker rm -f "$c" >/dev/null 2>&1; then
        echo "removed $c"
    fi
done

docker network rm "$NET" >/dev/null 2>&1 && echo "removed network $NET" || true
echo "Down."
