import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url))
const HOOK_DIR = new URL('./upstream-hooks/', import.meta.url)

const HOOKS = []
for (const name of readdirSync(HOOK_DIR)
  .filter((name) => name.endsWith('.mjs'))
  .sort()) {
  const { HOOKS: hooks } = await import(new URL(name, HOOK_DIR).href)
  assert.ok(Array.isArray(hooks), `passero/upstream-hooks/${name} must export a HOOKS array`)
  HOOKS.push(...hooks)
}

for (const hook of HOOKS) {
  test(`${hook.file} keeps Passero's hook`, () => {
    const path = join(REPO, hook.file)
    const advice = `${hook.file}: ${hook.why} On conflict: ${hook.onConflict}`
    assert.ok(existsSync(path), `missing file. ${advice}`)
    const text = readFileSync(path, 'utf8')
    assert.deepEqual(
      hook.contains.filter((needle) => !text.includes(needle)),
      [],
      `missing text. ${advice}`
    )
    assert.deepEqual(
      (hook.absent ?? []).filter((needle) => text.includes(needle)),
      [],
      `text that should be gone is back. ${advice}`
    )
  })
}
