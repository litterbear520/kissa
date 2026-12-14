#!/usr/bin/env node
// Finds Orca-named files, folders, markers, plugin ids and owner tags in the applied
// source that Passero could write into the user's home, so Passero never shares one with official Orca.
// Every hit must be renamed by a rule or listed in HOME_NAME_ALLOW with the reason it can stay.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const SCANNED = ['src/main', 'src/shared', 'src/cli', 'src/wsl-guest', 'native', 'config/nsis', 'resources/darwin', 'resources/linux', 'resources/win32']
const SOURCE_FILE = /\.(?:ts|mts|cts|js|mjs|cjs|rs|nsh|sh|ps1|cmd)$/
const NOT_SOURCE = /\.(?:test|spec)\.|test-support|fixture|\/__fixtures__\/|\/testing\/|test-harness|\.d\.ts$/
const SKIPPED_DIRS = new Set(['.git', 'node_modules', 'out', 'dist', '.build', 'target', '.worktrees'])

// An Orca name used as a path segment, file name, marker, plugin id or owner tag.
const ORCA_NAME =
  /(?<![\w@.-])\.orca(?:[-_][a-z0-9][\w-]*)?(?![\w])|(?<![\w@.-]|stablyai\/|github:stablyai\/)orca(?:[-_][a-z0-9][\w-]*)?(?![\w])|@?orca-managed(?:[-.][\w.-]*)?|[Mm]anaged by Orca\b|(?:BEGIN|END|>>>|<<<) ORCA\b|stablyai\/orca\/(?!pull\/|issues\/|blob\/|tree\/|releases|commit\/|discussions)[\w-]+/g
const MARKER = /orca-managed|anaged by Orca|ORCA$|stablyai\/orca\//
const PATH_CALL = /(?:\bjoin|\bresolve|joinPath|joinRemote\w*|joinWorktree\w*|\bposix\.join|\bwin32\.join|pathApi\.join|\bpath\.join|\.join)\(\s*$/
const PATH_CONSTANT = /\b[A-Z][A-Z0-9_]*(?:FILE|FILENAME|FILE_NAME|DIR|DIRNAME|DIR_NAME|DIRECTORY|FOLDER|MARKER|PATH|ROOT|ROOT_NAME|PLUGIN|PLUGIN_NAME|SKILL_NAME|EXTENSION|BUNDLE_NAME|OWNER|PREFIX)\s*(?::[^=]+)?=\s*$/
const PATH_KEY = /\b(?:dir|dirName|file|fileName|folder|markerName|owner|pluginFileName|startMarker|endMarker)\s*:\s*$/
// A literal on a line that roots it in Passero's own data folder, a temp folder or the app bundle never reaches the home.
const OWN_ROOT = /\b(?:userDataPath|userDataDir(?!\s*:)|getCanonicalUserDataPath|getUserDataPath|getDataFile)\b|tmpdir\(\)|\/tmp\/|TMPDIR|mkdtemp|resourcesPath|getAppPath\(|app\.getPath\(/
const FILE_EXTENSION = /\.(?:json|jsonc|js|mjs|cjs|ts|toml|md|sh|cmd|ps1|lock|ya?ml|env|exe|txt|probe)\b/

function listSource(root) {
  const files = []
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (!SKIPPED_DIRS.has(entry.name)) walk(path)
      } else if (entry.isFile()) {
        const file = relative(root, path).split(sep).join('/')
        if (SOURCE_FILE.test(file) && !NOT_SOURCE.test(file)) files.push(file)
      }
    }
  }
  for (const dir of SCANNED) if (existsSync(join(root, dir))) walk(join(root, dir))
  return files.sort()
}

const isComment = (line) => /^\s*(?:\/\/|\/\*|\*|;|rem\s|::)/i.test(line)
const isModuleSpecifier = (before) => /(?:\bfrom|\bimport|\brequire\(|\bimport\(|!include)\s*$/.test(before)

function quotedLiterals(line) {
  const pattern = /'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g
  return [...line.matchAll(pattern)].map((match) => ({
    value: match[1] ?? match[2] ?? match[3],
    before: line.slice(0, match.index)
  }))
}

function kindOf(token, literal, before) {
  if (MARKER.test(token)) return 'marker'
  const at = literal.indexOf(token)
  const left = literal[at - 1]
  const right = literal.slice(at + token.length)
  if ((left === '/' || left === '\\' || left === '~') || (/^[\\/]/.test(right) && !/^\/v\d/.test(right))) return 'path'
  if (FILE_EXTENSION.test(right.split(/[\s'"`]/)[0])) return 'file-name'
  const call = before.replace(/(?:(?:'[^']*'|"[^"]*"|`[^`]*`|[\w.$[\]]+(?:\(\))?)\s*,\s*)+$/, '')
  if (PATH_CALL.test(before) || PATH_CALL.test(call)) return 'path-segment'
  if (literal.trim() === token && (PATH_CONSTANT.test(before) || PATH_KEY.test(before))) return 'named'
  return null
}

/** Each hit is one Orca name in one literal that reads as a path, file name or marker. */
export function scanHomeNames(root) {
  const hits = []
  for (const file of listSource(root)) {
    readFileSync(join(root, file), 'utf8')
      .split('\n')
      .forEach((line, n) => {
        if (isComment(line)) return
        for (const { value, before } of quotedLiterals(line)) {
          if (isModuleSpecifier(before) || /^[a-z][\w+.-]*:\/\//i.test(value)) continue
          for (const [token] of value.matchAll(ORCA_NAME)) {
            const kind = kindOf(token, value, before)
            if (kind && !OWN_ROOT.test(line)) hits.push({ file, line: n + 1, token, kind, text: line.trim().slice(0, 150) })
          }
        }
      })
  }
  return hits
}

const globToRegExp = (glob) =>
  new RegExp(`^${glob.replace(/[.+^$()|[\]\\]/g, '\\$&').replace(/\*\*\/?/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*')}$`)

/** Splits hits into those an allow entry covers and those it does not; also returns entries that cover nothing. */
export function checkHomeNames(root, allow) {
  const entries = allow.flatMap((group) =>
    group.names.map((name) => ({ group, name, files: (group.files ?? ['**']).map(globToRegExp), used: false }))
  )
  const unexplained = []
  for (const hit of scanHomeNames(root)) {
    const entry = entries.find((e) => e.name === hit.token && e.files.some((re) => re.test(hit.file)))
    if (entry) entry.used = true
    else unexplained.push(hit)
  }
  return { unexplained, unused: entries.filter((e) => !e.used) }
}

function main() {
  const root = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '..', '..'))
  const hits = scanHomeNames(root)
  for (const hit of hits) console.log(`${hit.kind.padEnd(12)} ${hit.token}  ${hit.file}:${hit.line}  | ${hit.text}`)
  console.log(`${hits.length} hits; rebrand.mjs leftovers checks them against HOME_NAME_ALLOW`)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
