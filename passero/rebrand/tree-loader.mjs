// Loads a TypeScript module from the upstream tree (?tree=orca) or from the tree apply would write
// (?tree=passero), so a test can run both apps' code side by side without writing the applied tree.
import { existsSync, readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { runRules } from './rebrand.mjs'
import { RULES } from './rules.mjs'

export const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
export const { rewritten } = runRules(REPO, RULES)
const PROCESS_HOST = '@orca/process-host/'

registerHooks({
  resolve(specifier, context, nextResolve) {
    const tree = context.parentURL && new URL(context.parentURL).searchParams.get('tree')
    const base = !tree
      ? null
      : specifier.startsWith('.')
        ? fileURLToPath(new URL(specifier, context.parentURL))
        : specifier.startsWith(PROCESS_HOST)
          ? join(REPO, 'src/packages/process-host/src', specifier.slice(PROCESS_HOST.length))
          : null
    if (base === null) return nextResolve(specifier, context)
    const file = [`${base}.ts`, join(base, 'index.ts'), base].find((path) => path.endsWith('.ts') && existsSync(path))
    return { url: `${pathToFileURL(file).href}?tree=${tree}`, shortCircuit: true }
  },
  load(url, context, nextLoad) {
    const parsed = new URL(url)
    const tree = parsed.searchParams.get('tree')
    if (!tree) return nextLoad(url, context)
    const path = fileURLToPath(parsed)
    const applied = tree === 'passero' ? rewritten.get(relative(REPO, path).split(sep).join('/')) : undefined
    return { format: 'module-typescript', source: applied ?? readFileSync(path, 'utf8'), shortCircuit: true }
  }
})

export const importFromTree = (tree, file) => import(`${pathToFileURL(join(REPO, file)).href}?tree=${tree}`)
