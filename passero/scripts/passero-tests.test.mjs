import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planTests } from './passero-tests.mjs'

test('every changed test file is either run or reported, so a release never skips one silently', () => {
  const unitFiles = new Set(['src/a/x.test.ts', 'src/b/y.test.tsx', 'config/scripts/z.test.mjs'])
  const plan = planTests(
    [
      'src/b/y.test.tsx',
      'passero/scripts/merge-point.test.mjs',
      'src/a/x.test.ts',
      'src/a/x.ts',
      'mobile/src/phone.test.ts',
      'config/scripts/z.test.mjs',
      'tests/e2e/golden-journeys/journey.spec.ts'
    ],
    (file) => unitFiles.has(file)
  )
  assert.deepEqual(plan, {
    node: ['passero/scripts/merge-point.test.mjs'],
    vitest: ['config/scripts/z.test.mjs', 'src/a/x.test.ts', 'src/b/y.test.tsx'],
    unrun: ['mobile/src/phone.test.ts']
  })
})
