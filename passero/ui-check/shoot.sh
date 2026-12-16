#!/usr/bin/env bash
# Shoots each key's UI states with this checkout's e2e build into <out dir>/<key>/.
# Usage: bash passero/ui-check/shoot.sh <out dir> <key>...   (a key is a driver file name, e.g. 07 or merge-01-04;
# <key>-*.spec.ts files run with it). Build first: bash passero/ui-check/build-app.sh.
set -uo pipefail
out=$1
shift
here=$(cd "$(dirname "$0")" && pwd)
for key in "$@"; do
  dir="$out/$key"
  rm -rf "$dir"
  mkdir -p "$dir"
  specs=("$here/drivers/$key.spec.ts")
  for extra in "$here/drivers/$key"-*.spec.ts; do
    [ -e "$extra" ] && specs+=("$extra")
  done
  start=$(date +%s)
  # One run per test: tests in one file would otherwise share the seeded repo, and the branches and workspaces an
  # earlier test leaves behind change the names the next one gets.
  tests=()
  while IFS= read -r test; do
    tests+=("$test")
  done < <(npx playwright test --config "$here/playwright.config.ts" --list "${specs[@]}" 2>/dev/null |
    sed -n 's/^.* › \([^ ]*\.spec\.ts:[0-9]*\):[0-9]* › .*$/\1/p')
  status=0
  [ "${#tests[@]}" -gt 0 ] || status=1
  for i in "${!tests[@]}"; do
    SHOT_DIR="$dir" SHOT_PREFIX=passero ORCA_BACKGROUND_LAUNCH=1 SKIP_BUILD=1 ORCA_E2E_WEB_CLIENT=1 \
      PLAYWRIGHT_JSON_OUTPUT_FILE="$dir/results-$i.json" \
      npx playwright test --config "$here/playwright.config.ts" "$here/drivers/${tests[$i]}" --reporter=list,json \
      >> "$dir/run.log" 2>&1 || status=1
  done
  printf '{"key":"%s","exit":%d,"seconds":%d}\n' "$key" "$status" "$(($(date +%s) - start))" > "$dir/driver.json"
  echo "$key exit=$status shots=$(find "$dir" -maxdepth 1 -name '*.png' | wc -l | tr -d ' ')"
done
