import fs from 'node:fs'
import path from 'node:path'

const VERSION = { claude: '99.0.0 (Claude Code)', codex: 'codex-cli 99.0.0' } as const

/** Writes a stand-in claude or codex into dir. The app's probes (version, help, print mode, feature and server
 *  queries) get an answer at once; a session start prints a line, appends `logLine` to `log` and stays up. A
 *  version above any release keeps the app from offering a CLI update. */
export function writeAgentStub(
  dir: string,
  name: keyof typeof VERSION,
  log?: { file: string; line: string }
): void {
  const record = log ? `echo "${log.line}" >> '${log.file}'\n` : ''
  fs.writeFileSync(
    path.join(dir, name),
    `#!/bin/sh
for a in "$@"; do
  case "$a" in
    --version|-v) echo '${VERSION[name]}'; exit 0 ;;
    --help|-h|-p|--print) exit 0 ;;
  esac
done
subcommand() {
  while [ $# -gt 0 ]; do
    case "$1" in
      -c|--config|-m|--model) shift ;;
      -*) ;;
      *) echo "$1"; return ;;
    esac
    shift
  done
}
case "$(subcommand "$@")" in
  features|app-server|mcp|auth|login|doctor) exit 0 ;;
esac
${record}echo "${name} stub: $*"
sleep 600
`,
    { mode: 0o755 }
  )
}
