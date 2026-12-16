#!/usr/bin/env bash
# Shoots UI states with this checkout's e2e build into <out dir>/<key>/.
# Usage: bash passero/ui-check/shoot.sh <out dir> <unit>...   A unit is
#   <key>                every test of <key>.spec.ts and <key>-*.spec.ts (07, merge-01-04),
#   <key>/<file>         one file of a key (17/17-more),
#   <key>/<file>~<word>  the tests of that file whose title has "<word> " (17/17~item1),
#   <key>@<file>:<line>  one test, as listed in a tests-*.tsv (used to shoot a test again).
# Each test writes tests-<run>.tsv lines "<file>:<line><TAB><shot>" for the shots it made.
# Build first: bash passero/ui-check/build-app.sh.
set -uo pipefail
out=$1
shift
here=$(cd "$(dirname "$0")" && pwd)
config="$here/playwright.config.ts"
for unit in "$@"; do
  grep=()
  if [[ $unit == *@* ]]; then
    key=${unit%%@*}
    specs=("$here/drivers/${unit#*@}")
  elif [[ $unit == */* ]]; then
    key=${unit%%/*}
    file=${unit#*/}
    if [[ $file == *~* ]]; then
      grep=(--grep "${file#*~} ")
      file=${file%%~*}
    fi
    specs=("$here/drivers/$file.spec.ts")
  else
    key=$unit
    specs=("$here/drivers/$key.spec.ts")
    for extra in "$here/drivers/$key"-*.spec.ts; do
      [ -e "$extra" ] && specs+=("$extra")
    done
  fi
  name=$(printf '%s' "${unit#*[/@]}" | tr -c 'A-Za-z0-9.-' '_')
  dir="$out/$key"
  mkdir -p "$dir"
  start=$(date +%s)
  # One run per test: tests in one file would otherwise share the seeded repo, and the branches and workspaces an
  # earlier test leaves behind change the names the next one gets.
  tests=()
  while IFS= read -r test; do
    tests+=("$test")
  done < <(npx playwright test --config "$config" --list ${grep[@]+"${grep[@]}"} "${specs[@]}" 2>>"$dir/run-$name.log" |
    sed -n 's/^.* › \([^ ]*\.spec\.ts:[0-9]*\):[0-9]* › .*$/\1/p')
  status=0
  [ "${#tests[@]}" -gt 0 ] || status=1
  for i in "${!tests[@]}"; do
    marker="$dir/.before-$name-$i"
    touch "$marker"
    SHOT_DIR="$dir" SHOT_PREFIX=passero ORCA_BACKGROUND_LAUNCH=1 SKIP_BUILD=1 ORCA_E2E_WEB_CLIENT=1 \
      PLAYWRIGHT_JSON_OUTPUT_FILE="$dir/results-$name-$i.json" \
      npx playwright test --config "$config" "$here/drivers/${tests[$i]}" --reporter=list,json \
      >> "$dir/run-$name.log" 2>&1 || status=1
    find "$dir" -maxdepth 1 -name '*.png' -newer "$marker" -exec basename {} \; |
      awk -v test="${tests[$i]}" '{ print test "\t" $0 }' >> "$dir/tests-$name.tsv"
    rm -f "$marker"
  done
  printf '{"unit":"%s","exit":%d,"seconds":%d}\n' "$unit" "$status" "$(($(date +%s) - start))" \
    > "$dir/driver-$name.json"
  echo "$unit exit=$status seconds=$(($(date +%s) - start))"
done
