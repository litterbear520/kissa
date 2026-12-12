#!/usr/bin/env bash
set -euo pipefail

REPO="${GITHUB_REPOSITORY:?set GITHUB_REPOSITORY to owner/name}"
NOT_PASSERO='select(.path | startswith(".github/workflows/passero-") | not)'

disable_workflows() {
  local ids
  ids="$(gh api --paginate "repos/$REPO/actions/workflows" \
    --jq ".workflows[] | $NOT_PASSERO | select(.state == \"active\") | .id")"
  for id in $ids; do
    gh api -X PUT "repos/$REPO/actions/workflows/$id/disable"
  done
  echo "Disabled $(printf '%s\n' "$ids" | grep -c . || true) workflow(s)"
}

cancel_runs() {
  local sha="$1" pass ids out
  # Push-triggered runs can take a few seconds to show up, so look more than once.
  for pass in 1 2 3; do
    ids="$(gh api --paginate "repos/$REPO/actions/runs?head_sha=$sha&per_page=100" \
      --jq ".workflow_runs[] | $NOT_PASSERO | select(.status != \"completed\") | .id")"
    for id in $ids; do
      if ! out="$(gh api -X POST "repos/$REPO/actions/runs/$id/cancel" 2>&1)"; then
        printf '%s' "$out" | grep -q 'HTTP 409' || { echo "::error::cancel run $id: $out"; exit 1; }
      fi
    done
    [ "$pass" = 3 ] || sleep 10
  done
}

case "${1:-}" in
  disable) disable_workflows ;;
  cancel-runs) cancel_runs "${2:?cancel-runs needs a commit SHA}" ;;
  *) echo "usage: $0 disable | cancel-runs SHA" >&2; exit 2 ;;
esac
