#!/usr/bin/env bash
# dsh-plugin-session-delete — installer.
# 1) adds the plugin as a profile dependency (its cordis.patch.yml becomes a
#    bundle layer: the loader mounts the session-delete row automatically);
# 2) applies the three core seams (idempotent; skipped when already applied).
#
# Usage:  ./install.sh [profile]        (profile defaults to "web")
set -euo pipefail
PROFILE="${1:-web}"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "==> adding dsh-plugin-session-delete to profile '$PROFILE' (bundle layer)"
dsh plugin --profile "$PROFILE" add "$REPO_DIR"

echo "==> applying core seams (agent-loop / ui-workspace / apiproxy)"
node "$REPO_DIR/scripts/apply-patches.mjs" apply

echo
echo "Done. Restart the dsh service to load everything:"
echo "   1) stop it (Ctrl-C in the terminal running \"dsh web\", or kill the process)"
echo "   2) run:  dsh --profile $PROFILE"
