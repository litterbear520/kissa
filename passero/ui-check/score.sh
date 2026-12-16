#!/usr/bin/env bash
# Scores the Router/Projects redesign: builds the app, shoots the prototype and the app, runs the audit driver and
# prints the three checks (passero/ui-check/score). Runs on the Mac. Usage: bash passero/ui-check/score.sh <out dir>
# SKIP_BUILD=1 reuses the last build; SKIP_SHOTS=1 keeps the shots already in <out dir>; SCORE_SCREENS="a b" audits only
# those screens (for a quick look; the verdicts then cover only them). Exit status: 0 when all three checks pass.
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
if [ "${SKIP_SHOTS:-}" != 1 ]; then
  rm -rf "$out/proto" "$out/proto-scan" "$out/app"
  zsh "$here/proto-shots.sh" "$out/proto" "$out/proto-scan" > "$out/proto.log" 2>&1 || echo "prototype shots failed, see $out/proto.log"
  bash "$here/shoot.sh" "$out/app" home/home
fi
# One run per screen: each audits one screen in a fresh app (drivers/home-audit.spec.ts).
rm -rf "$out/audit"
mkdir -p "$out/audit"
spec="$here/drivers/home-audit.spec.ts"
screens=$(npx playwright test --config "$here/playwright.config.ts" "$spec" --list 2>/dev/null |
  sed -n 's/^.* › audit \([^ ]*\)$/\1/p')
screens=${SCORE_SCREENS:-$screens}
for screen in $screens; do
  from=0
  resumes=0
  while :; do
    part="$out/audit/$screen@$from.json"
    ORCA_BACKGROUND_LAUNCH=1 SKIP_BUILD=1 ORCA_E2E_WEB_CLIENT=1 AUDIT_OUT="$out/audit" AUDIT_FROM=$from AUDIT_RESUMES=$resumes \
      npx playwright test --config "$here/playwright.config.ts" "$spec" --grep "audit $screen\$" --reporter=list \
      >> "$out/audit.log" 2>&1 || echo "audit of $screen from control $from failed, see $out/audit.log"
    if [ ! -f "$part" ]; then
      printf '{"name":"%s","from":%d,"crashed":true}\n' "$screen" "$from" > "$part"
      break
    fi
    next=$(node -e 'const r = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")); console.log(r.resumeAt ?? "")' "$part")
    [ -n "$next" ] || break
    echo "$screen: resuming at control $next in a fresh app"
    from=$next
    resumes=$((resumes + 1))
  done
done
node "$here/score/index.mjs" "$out/proto" "$out/app/home" "$out/audit" "$out/proto-scan"
status=$?
echo "score.sh total $(($(date +%s) - start)) s"
exit $status
