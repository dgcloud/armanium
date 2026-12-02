#!/usr/bin/env bash
# Create the shared docker network used by all standalone containers.
set -euo pipefail
. "$(dirname "${BASH_SOURCE[0]}")/_env.sh"

if docker network inspect "$NET" >/dev/null 2>&1; then
    echo "Network '$NET' already exists."
else
    docker network create "$NET" >/dev/null
    echo "Created network '$NET'."
fi
