#!/usr/bin/env node
// Copies the brand kit's finished icon files into the icon folder: `node passero/scripts/import-icons.mjs <kit dir>`.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { iconSourceProblems } from '../rebrand/rebrand.mjs'
import { ICON_DIR, ICON_SOURCES } from '../rebrand/rules.mjs'

const kit = process.argv[2]
if (!kit) {
  console.error('usage: import-icons.mjs <brand kit dir>')
  process.exit(2)
}
const missing = ICON_SOURCES.map(({ kit: file }) => file).filter((file) => !existsSync(join(kit, file)))
if (missing.length > 0) {
  console.error(`the kit has no ${missing.join(', ')}`)
  process.exit(1)
}
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
mkdirSync(join(root, ICON_DIR), { recursive: true })
for (const { kit: file } of ICON_SOURCES) copyFileSync(join(kit, file), join(root, ICON_DIR, basename(file)))
const problems = iconSourceProblems(root)
for (const problem of problems) console.error(problem)
console.log(problems.length === 0 ? `copied ${ICON_SOURCES.length} files into ${ICON_DIR}` : 'copied, but the files above are wrong')
process.exitCode = problems.length === 0 ? 0 : 1
