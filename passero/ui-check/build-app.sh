#!/usr/bin/env bash
# Builds this checkout's e2e app the way upstream's e2e workflow does, then switches native modules to Electron.
set -euo pipefail
VITE_EXPOSE_STORE=true ORCA_CI_MAIN_SOURCEMAPS=0 pnpm run build:electron-vite:parallel --mode e2e
pnpm run build:cli
pnpm run build:web-from-renderer
pnpm run ensure:electron-runtime
