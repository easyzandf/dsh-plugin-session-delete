#!/usr/bin/env bash
# dsh-plugin-session-delete — uninstaller.
# Removes the profile dependency (dropping its bundle layer) and reverts the
# three core seams back to the pristine official files.
#
# Usage:  ./uninstall.sh [profile]     (profile defaults to "web")
set -euo pipefail
PROFILE="${1:-web}"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "==> removing dsh-plugin-session-delete from profile '$PROFILE'"
dsh plugin --profile "$PROFILE" remove dsh-plugin-session-delete || echo "(not present as a dependency — continuing)"

echo "==> reverting core seams"
node "$REPO_DIR/scripts/apply-patches.mjs" revert

echo
echo "Uninstalled. Restart the dsh service to complete."
