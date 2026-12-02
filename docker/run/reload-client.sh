#!/usr/bin/env bash
# Rebuild the client image and recreate ONLY the client container,
# leaving the rest of the stack running.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/_env.sh"

echo ">> Rebuilding client image..."
( cd "$PROJECT_ROOT" && ./gradlew buildClientImage )

echo ">> Recreating only the client container..."
"$SCRIPT_DIR/run-client.sh"

echo ">> Done. Other containers were left untouched."
