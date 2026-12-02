#!/usr/bin/env bash
# Rebuild the repository image and recreate ONLY the alfresco container,
# leaving the rest of the stack running.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/_env.sh"

echo ">> Rebuilding repository image..."
( cd "$PROJECT_ROOT" && ./gradlew :repository-docker:buildDockerImage )

echo ">> Recreating only the alfresco container..."
"$SCRIPT_DIR/run-repository.sh"

echo ">> Done. Other containers were left untouched."
