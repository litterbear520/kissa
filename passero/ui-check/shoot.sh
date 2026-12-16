#!/usr/bin/env bash
# Shoots each key's UI states with this checkout's e2e build into <out dir>/<key>/.
# Usage: bash passero/ui-check/shoot.sh <out dir> <key>...   (a key is a driver file name, e.g. 07 or merge-01-04;
# <key>-*.spec.ts files run with it). Build first: pnpm run build:electron-vite:parallel --mode e2e, build:cli, build:web.
# A failing driver is recorded in <out dir>/<key>/driver.json and does not stop the others.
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
  SHOT_DIR="$dir" SHOT_PREFIX=passero ORCA_BACKGROUND_LAUNCH=1 SKIP_BUILD=1 ORCA_E2E_WEB_CLIENT=1 \
    PLAYWRIGHT_JSON_OUTPUT_FILE="$dir/results.json" \
    npx playwright test --config "$here/playwright.config.ts" "${specs[@]}" --reporter=list,json \
    > "$dir/run.log" 2>&1
  status=$?
  printf '{"key":"%s","exit":%d,"seconds":%d}\n' "$key" "$status" "$(($(date +%s) - start))" > "$dir/driver.json"
  echo "$key exit=$status shots=$(find "$dir" -maxdepth 1 -name '*.png' | wc -l | tr -d ' ')"
done
