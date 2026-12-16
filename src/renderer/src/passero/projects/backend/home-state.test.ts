// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { EMPTY_RECORD, withResolved } from './home-record'
import { currentRecord, openHomeRecord, updateRecord } from './home-state'

const mark = (at: number) => ({ at, seen: { question: null, settledAt: null } })

it('saves again after a write that failed', async () => {
  const written: string[] = []
  let full = true
  const writeFile = async ({ content }: { content: string }) => {
    if (full) {
      throw new Error('disk full')
    }
    written.push(content)
    return { ok: true }
  }
  Object.assign(window, {
    api: { fs: { pathExists: async () => true, createDir: async () => {}, writeFile } }
  })
  openHomeRecord('/home', EMPTY_RECORD)
  await expect(updateRecord((r) => withResolved(r, 'w1', mark(1)))).rejects.toThrow('disk full')
  full = false
  await updateRecord((r) => withResolved(r, 'w2', mark(2)))
  expect(written).toHaveLength(1)
  expect(JSON.parse(written[0]).resolved).toEqual({ w1: mark(1), w2: mark(2) })
  expect(currentRecord().resolved).toEqual({ w1: mark(1), w2: mark(2) })
})
