#!/usr/bin/env node
// Finds Orca-named files, folders, markers, plugin ids and owner tags in the applied source that
// Passero could write into, read from or match in the user's home, so Passero never shares one with
// official Orca: string literals, arrays of path segments, regex and glob patterns, and renderer text.
// Every hit must be renamed by a rule or listed in HOME_NAME_ALLOW with the reason it can stay.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { HOME_NAME_ALLOW } from './rules.mjs'

const SCANNED = [
  'src/main', 'src/shared', 'src/cli', 'src/wsl-guest', 'src/renderer', 'src/preload', 'native', 'config/nsis',
  'resources/darwin', 'resources/linux', 'resources/win32'
]
const SOURCE_FILE = /\.(?:ts|tsx|mts|cts|js|mjs|cjs|rs|nsh|sh|ps1|cmd)$/
const SCRIPT_FILE = /\.(?:ts|tsx|mts|cts|js|mjs|cjs)$/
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
// An array is a list of path segments when it is joined, spread into a path, or holds a dot folder.
const SEGMENTS_CONSTANT = /\b[A-Z][A-Z0-9_]*(?:SEGMENTS|PATH|DIR|ROOT|FOLDER)S?\s*(?::[^=]+)?=\s*$/
const REGEX_START = /(?:^|[=(,:!&|?{};[]|\breturn|\btypeof|\bcase)\s*$/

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

/** The string and regex literals on one line, each with the line's code masked around it. */
function literals(line, script) {
  const found = []
  let code = ''
  for (let i = 0; i < line.length; ) {
    const c = line[i]
    if (script && c === '/' && line[i + 1] === '/') break
    const regex = script && c === '/' && line[i + 1] !== '*' && REGEX_START.test(code)
    if (c === "'" || c === '"' || c === '`' || regex) {
      let j = i + 1
      let inClass = false
      while (j < line.length && (line[j] !== (regex ? '/' : c) || inClass)) {
        if (line[j] === '\\') j++
        else if (regex && line[j] === '[') inClass = true
        else if (regex && line[j] === ']') inClass = false
        j++
      }
      if (j >= line.length) break
      found.push({ value: line.slice(i + 1, j), regex, start: i, before: line.slice(0, i), code })
      code += c + ' '.repeat(j - i - 1) + line[j]
      i = j + 1
      if (regex) while (/[dgimsuyv]/.test(line[i] ?? '')) code += line[i++]
    } else {
      code += c
      i++
    }
  }
  return found.map((literal) => ({ ...literal, line: code.padEnd(line.length) }))
}

// A regex's own spelling of a name: [\\/] stands for a path separator, \. for a dot, \- for a hyphen.
const regexText = (source) => source.replace(/\[(?:\\\\\/|\/\\\\)\]/g, '/').replace(/\\([^\w])/g, '$1')

const isRegex = (literal) => literal.regex || /RegExp\(\s*$/.test(literal.before)
// A RegExp() string spells each regex backslash twice.
const textOf = (literal) =>
  !isRegex(literal) ? literal.value : regexText(literal.regex ? literal.value : literal.value.replaceAll('\\\\', '\\'))

function arrayOfSegments({ before, start, line }, siblings) {
  const open = []
  for (let i = 0; i < start; i++) {
    if ('([{'.includes(line[i])) open.push(i)
    else if (')]}'.includes(line[i])) open.pop()
  }
  const at = open.at(-1)
  if (at === undefined || line[at] !== '[') return false
  let depth = 0
  let end = at
  for (; end < line.length; end++) {
    if ('([{'.includes(line[end])) depth++
    else if (')]}'.includes(line[end]) && --depth === 0) break
  }
  const inArray = siblings.filter((other) => other.start > at && other.start < end && !other.regex)
  return (
    /^\]\.join\(\s*(?:\w*[Ss]ep(?:arator)?|['"`][\\/]+['"`])\s*\)/.test(line.slice(end)) ||
    SEGMENTS_CONSTANT.test(before.slice(0, at)) ||
    /\b(?:join|resolve)\([^()]*\.\.\.$/.test(before.slice(0, at)) ||
    inArray.some((other) => /^\.[\w-]/.test(other.value))
  )
}

function kindOf(token, at, literal, siblings) {
  const { value, before } = literal
  if (MARKER.test(token)) return 'marker'
  const left = value[at - 1]
  const right = value.slice(at + token.length)
  if (isRegex(literal)) {
    // A name pattern: a dot name, a path part, or a name stem matched from its start. A scheme or id prefix (orca-paste:) is not.
    if (right.startsWith(':') || left === ':') return null
    const stem = (left === '^' || left === undefined) && token.includes('-')
    return token.startsWith('.') || left === '/' || right.startsWith('/') || stem ? 'regex' : null
  }
  if (left === '*' || /^[-.]?\*/.test(right)) return 'glob'
  if ((left === '/' || left === '\\' || left === '~') || (/^[\\/]/.test(right) && !/^\/v\d/.test(right))) return 'path'
  if (FILE_EXTENSION.test(right.split(/[\s'"`]/)[0])) return 'file-name'
  const call = before.replace(/(?:(?:'[^']*'|"[^"]*"|`[^`]*`|[\w.$[\]]+(?:\(\))?)\s*,\s*)+$/, '')
  if (PATH_CALL.test(before) || PATH_CALL.test(call)) return 'path-segment'
  if (value.trim() === token && (PATH_CONSTANT.test(before) || PATH_KEY.test(before))) return 'named'
  if (value.trim() === token && arrayOfSegments(literal, siblings)) return 'path-segment'
  return null
}

/** Each hit is one Orca name in one literal that reads as a path, path segment, file name, marker, regex or glob. */
export function scanHomeNames(root) {
  const hits = []
  for (const file of listSource(root)) {
    const script = SCRIPT_FILE.test(file)
    readFileSync(join(root, file), 'utf8')
      .split('\n')
      .forEach((line, n) => {
        if (isComment(line) || OWN_ROOT.test(line)) return
        const found = literals(line, script)
        for (const literal of found) {
          if (isModuleSpecifier(literal.before) || /^[a-z][\w+.-]*:\/\//i.test(literal.value)) continue
          const asRegex = isRegex(literal)
          const value = textOf(literal)
          for (const match of value.matchAll(ORCA_NAME)) {
            const kind = kindOf(match[0], match.index, { ...literal, value }, found)
            // A pattern names a whole family by its stem: .orca- in /^\.orca-/ or '.orca-*'.
            const stem = (kind === 'regex' || kind === 'glob') && value[match.index + match[0].length] === '-'
            if (kind) hits.push({ file, line: n + 1, token: stem ? `${match[0]}-` : match[0], kind, text: line.trim().slice(0, 150) })
          }
        }
      })
  }
  return hits
}

/**
 * Each literal, string or regex, that still spells a name a rule gave a passero name. Such a literal is a
 * reader or writer the rules missed, so it no longer meets the other side; no allow group can excuse it.
 */
export function findRetiredNames(root, retired) {
  const hits = []
  for (const file of listSource(root)) {
    const script = SCRIPT_FILE.test(file)
    readFileSync(join(root, file), 'utf8')
      .split('\n')
      .forEach((line, n) => {
        if (isComment(line)) return
        for (const literal of literals(line, script)) {
          const match = retired.exec(textOf(literal))
          if (match) hits.push({ file, line: n + 1, token: match[0], text: line.trim().slice(0, 150) })
        }
      })
  }
  return hits
}

const globToRegExp = (glob) =>
  new RegExp(`^${glob.replace(/[.+^$()|[\]\\]/g, '\\$&').replace(/\*\*\/?/g, '\u0000').replace(/\*/g, '[^/]*').replace(/\u0000/g, '.*')}$`)

/**
 * Splits hits into those an allow entry covers and those it does not, counts the hits each group covers,
 * and returns the entries that cover nothing.
 */
export function checkHomeNames(root, allow) {
  const entries = allow.flatMap((group) =>
    group.names.map((name) => ({ group, name, files: (group.files ?? ['**']).map(globToRegExp), used: false }))
  )
  const counts = new Map(allow.map((group) => [group.id, 0]))
  const unexplained = []
  for (const hit of scanHomeNames(root)) {
    const entry = entries.find((e) => e.name === hit.token && e.files.some((re) => re.test(hit.file)))
    if (entry) {
      entry.used = true
      counts.set(entry.group.id, counts.get(entry.group.id) + 1)
    } else unexplained.push(hit)
  }
  return { unexplained, unused: entries.filter((e) => !e.used), counts }
}

function main() {
  const root = resolve(process.argv[2] ?? join(dirname(fileURLToPath(import.meta.url)), '..', '..'))
  const { unexplained, unused, counts } = checkHomeNames(root, HOME_NAME_ALLOW)
  for (const group of HOME_NAME_ALLOW) {
    const scope = group.files ? `${group.files.length} file scopes` : 'no file scope'
    console.log(`${group.id.padEnd(30)} ${String(counts.get(group.id)).padStart(4)} hits  ${scope}`)
  }
  for (const hit of unexplained) console.log(`unexplained ${hit.kind} ${hit.token}  ${hit.file}:${hit.line}  | ${hit.text}`)
  if (unused.length > 0) console.log(`${unused.length} allow entries match nothing in this tree`)
  return unexplained.length === 0 ? 0 : 1
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main()
