import { describe, expect, it } from 'vitest'
import { EMPTY_RECORD, parseHomeRecord, serializeHomeRecord, withResolved } from './home-record'

describe('state.json resolved list', () => {
  it('reads a missing or broken file as nothing resolved', () => {
    expect(parseHomeRecord(null).resolved).toEqual([])
    expect(parseHomeRecord('{ not json').resolved).toEqual([])
    expect(parseHomeRecord('{"resolved": "w1"}').resolved).toEqual([])
    expect(parseHomeRecord('{"resolved": ["w1", 7, "", "w1", "w2"]}').resolved).toEqual([
      'w1',
      'w2'
    ])
  })

  it('marks resolved once however often it is clicked, and reopening removes it', () => {
    const once = withResolved(EMPTY_RECORD, 'w1', true)
    const twice = withResolved(once, 'w1', true)
    expect(twice).toBe(once)
    expect(twice.resolved).toEqual(['w1'])
    const reopened = withResolved(twice, 'w1', false)
    expect(reopened.resolved).toEqual([])
    expect(withResolved(reopened, 'w1', false)).toBe(reopened)
  })

  it('survives a write and read back', () => {
    const record = withResolved(withResolved(EMPTY_RECORD, 'w1', true), 'w2', true)
    expect(parseHomeRecord(serializeHomeRecord(record)).resolved).toEqual(['w1', 'w2'])
  })
})
