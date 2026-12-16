#!/usr/bin/env bash
# Shoots UI states with this checkout's e2e build into <out dir>/<key>/.
# Usage: bash passero/ui-check/shoot.sh <out dir> <unit>...   A unit is a key (07, merge-01-04: its <key>.spec.ts and
# <key>-*.spec.ts) or <key>/<file> for one file of a key (17/17-more), so one key's files can go to different shards.
# Build first: bash passero/ui-check/build-app.sh.
set -uo pipefail
out=$1
shift
here=$(cd "$(dirname "$0")" && pwd)
for unit in "$@"; do
  key=${unit%%/*}
  dir="$out/$key"
  mkdir -p "$dir"
  if [ "$unit" != "$key" ]; then
    specs=("$here/drivers/${unit#*/}.spec.ts")
  else
    specs=("$here/drivers/$key.spec.ts")
    for extra in "$here/drivers/$key"-*.spec.ts; do
      [ -e "$extra" ] && specs+=("$extra")
    done
  fi
  name=${unit#*/}
  start=$(date +%s)
  # One run per test: tests in one file would otherwise share the seeded repo, and the branches and workspaces an
  # earlier test leaves behind change the names the next one gets.
  tests=()
  while IFS= read -r test; do
    tests+=("$test")
  done < <(npx playwright test --config "$here/playwright.config.ts" --list "${specs[@]}" 2>>"$dir/run-$name.log" |
    sed -n 's/^.* › \([^ ]*\.spec\.ts:[0-9]*\):[0-9]* › .*$/\1/p')
  status=0
  [ "${#tests[@]}" -gt 0 ] || status=1
  for i in "${!tests[@]}"; do
    SHOT_DIR="$dir" SHOT_PREFIX=passero ORCA_BACKGROUND_LAUNCH=1 SKIP_BUILD=1 ORCA_E2E_WEB_CLIENT=1 \
      PLAYWRIGHT_JSON_OUTPUT_FILE="$dir/results-$name-$i.json" \
      npx playwright test --config "$here/playwright.config.ts" "$here/drivers/${tests[$i]}" --reporter=list,json \
      >> "$dir/run-$name.log" 2>&1 || status=1
  done
  printf '{"unit":"%s","exit":%d,"seconds":%d}\n' "$unit" "$status" "$(($(date +%s) - start))" \
    > "$dir/driver-$name.json"
  echo "$unit exit=$status seconds=$(($(date +%s) - start))"
done
