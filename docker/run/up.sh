#!/usr/bin/env bash
# Start the whole stack as individual containers, in dependency order.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/_env.sh"

"$SCRIPT_DIR/00-network.sh"
"$SCRIPT_DIR/run-postgres.sh"
"$SCRIPT_DIR/run-activemq.sh"
"$SCRIPT_DIR/run-transform.sh"
"$SCRIPT_DIR/run-solr.sh"
"$SCRIPT_DIR/run-repository.sh"
"$SCRIPT_DIR/run-share.sh"
"$SCRIPT_DIR/run-client.sh"

echo
echo "All containers started on network '$NET'."
echo "  Repository : http://localhost:${HTTP_PORT}/alfresco   (admin / admin)"
echo "  Share      : http://localhost:8081/share             (admin / admin)"
echo "  Client     : http://localhost:${CLIENT_PORT}"
echo "Note: the repository takes a few minutes to fully start."
