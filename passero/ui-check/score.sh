#!/usr/bin/env bash
# Scores the Router/Projects redesign: builds the app, shoots the prototype and the app, runs the audit driver and
# prints the three checks (passero/ui-check/score). Runs on the Mac. Usage: bash passero/ui-check/score.sh <out dir>
# SKIP_BUILD=1 reuses the last build. Exit status: 0 when all three checks pass.
set -uo pipefail
out=$(mkdir -p "$1" && cd "$1" && pwd)
here=$(cd "$(dirname "$0")" && pwd)
cd "$here/../.."
start=$(date +%s)
# A private temp root: the e2e harness pins folder names under os.tmpdir(), so a shared one collides with other runs.
export TMPDIR=${SCORE_TMPDIR:-/tmp/hrp-checks-tmp/}
mkdir -p "$TMPDIR"
if [ "${SKIP_BUILD:-}" != 1 ]; then
  bash "$here/build-app.sh" > "$out/build.log" 2>&1 || { echo "build failed, see $out/build.log"; exit 2; }
fi
rm -rf "$out/proto" "$out/proto-scan" "$out/app"
zsh "$here/proto-shots.sh" "$out/proto" "$out/proto-scan" > "$out/proto.log" 2>&1 || echo "prototype shots failed, see $out/proto.log"
bash "$here/shoot.sh" "$out/app" home/home
# One run per screen: each audits one screen in a fresh app (drivers/home-audit.spec.ts).
rm -rf "$out/audit"
mkdir -p "$out/audit"
spec="$here/drivers/home-audit.spec.ts"
screens=$(npx playwright test --config "$here/playwright.config.ts" "$spec" --list 2>/dev/null |
  sed -n 's/^.* › audit \([^ ]*\)$/\1/p')
for screen in $screens; do
  ORCA_BACKGROUND_LAUNCH=1 SKIP_BUILD=1 ORCA_E2E_WEB_CLIENT=1 AUDIT_OUT="$out/audit" \
    npx playwright test --config "$here/playwright.config.ts" "$spec" --grep "audit $screen\$" --reporter=list \
    >> "$out/audit.log" 2>&1 || echo "audit of $screen failed, see $out/audit.log"
  [ -f "$out/audit/$screen.json" ] || printf '{"name":"%s","crashed":true}\n' "$screen" > "$out/audit/$screen.json"
done
node "$here/score/index.mjs" "$out/proto" "$out/app/home" "$out/audit" "$out/proto-scan"
status=$?
echo "score.sh total $(($(date +%s) - start)) s"
exit $status
