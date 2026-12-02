#!/usr/bin/env bash
# Sourced by the other run-*.sh scripts. Loads docker/.env and derives helpers.
# Not meant to be executed directly.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="$SCRIPT_DIR/../.env"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

if [ ! -f "$ENV_FILE" ]; then
    echo "Missing $ENV_FILE — run './gradlew generateComposeEnv' first." >&2
    exit 1
fi

set -a
# shellcheck disable=SC1090
. "$ENV_FILE"
set +a

NET="${DOCKER_NETWORK:-loftux-net}"
