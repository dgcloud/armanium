#!/usr/bin/env bash
# Rebuild the share image and recreate ONLY the share container,
# leaving the rest of the stack running.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/_env.sh"

echo ">> Rebuilding share image..."
( cd "$PROJECT_ROOT" && ./gradlew :share-docker:buildDockerImage )

echo ">> Recreating only the share container..."
"$SCRIPT_DIR/run-share.sh"

echo ">> Done. Other containers were left untouched."
