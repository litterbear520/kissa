import { describe, expect, it } from 'vitest'
import {
  EMPTY_RECORD,
  parseHomeRecord,
  reopens,
  serializeHomeRecord,
  withMoved,
  withResolved
} from './home-record'

const SEEN = { question: null, settledAt: 100 }

describe('state.json resolved marks', () => {
  it('reads a missing or broken file as nothing resolved', () => {
    expect(parseHomeRecord(null).resolved).toEqual({})
    expect(parseHomeRecord('{ not json').resolved).toEqual({})
    expect(parseHomeRecord('{"resolved": "w1"}').resolved).toEqual({})
    expect(
      parseHomeRecord('{"resolved": {"w1": 5, "w2": "x", "": 3, "w3": -1, "w4": {"seen": {}}}}')
        .resolved
    ).toEqual({ w1: { at: 5, seen: null } })
  })

  it('keeps marks from the older formats resolved until a read fills in what they saw', () => {
    expect(parseHomeRecord('{"resolved": ["w1", 7, "", "w1"]}').resolved).toEqual({
      w1: { at: 0, seen: null }
    })
  })

  it('marks once however often it is clicked, and reopening takes the mark away', () => {
    const once = withResolved(EMPTY_RECORD, 'w1', { at: 1, seen: SEEN })
    expect(withResolved(once, 'w1', { at: 1, seen: SEEN })).toBe(once)
    const reopened = withResolved(once, 'w1', null)
    expect(reopened.resolved).toEqual({})
    expect(withResolved(reopened, 'w1', null)).toBe(reopened)
  })

  it('survives a write and read back, with the Workers moved to a Project', () => {
    const record = withMoved(withResolved(EMPTY_RECORD, 'w1', { at: 1, seen: SEEN }), 'w2', 'P')
    const read = parseHomeRecord(serializeHomeRecord(record))
    expect(read.resolved).toEqual({ w1: { at: 1, seen: SEEN } })
    expect(read.moved).toEqual({ w2: 'P' })
    expect(withMoved(read, 'w2', 'P')).toBe(read)
  })
})

describe('what brings a resolved Worker back', () => {
  it('is a question it had not asked when resolved, or a new settlement', () => {
    expect(reopens(SEEN, SEEN)).toBe(false)
    expect(reopens(SEEN, { question: 'q1', settledAt: 100 })).toBe(true)
    expect(reopens({ question: 'q1', settledAt: null }, { question: 'q1', settledAt: null })).toBe(
      false
    )
    expect(reopens({ question: 'q1', settledAt: null }, { question: null, settledAt: null })).toBe(
      false
    )
    expect(reopens({ question: null, settledAt: null }, SEEN)).toBe(true)
    // A report the same second as the resolve still differs from what was seen.
    expect(reopens(SEEN, { question: null, settledAt: 101 })).toBe(true)
  })
})

describe('where a Lead runs', () => {
  it('reads the first format’s terminal or chat as the host identity, without its tab', () => {
    const read = parseHomeRecord(
      JSON.stringify({
        router: {
          workspaceId: 'folder:r',
          address: 'orca_session_id:00000000-0000-4000-8000-000000000001',
          terminal: null,
          tabId: 'tab-a',
          former: ['term_old'],
          runs: ['run1']
        },
        projects: {
          P: { workspaceId: 'folder:p', address: 'term_2', terminal: 'term_2', tabId: 't' }
        }
      })
    )
    expect(read.router?.at).toEqual({
      kind: 'chat',
      session: '00000000-0000-4000-8000-000000000001'
    })
    expect(read.router?.runs).toEqual(['run1'])
    expect(read.projects.P?.at).toEqual({ kind: 'terminal', handle: 'term_2', pane: null })
    expect(read.projects.P?.address).toBe('term_2')
    expect(JSON.stringify(read)).not.toContain('tab')
  })

  it('round-trips a terminal pane, and a Lead that does not run has no address', () => {
    const lead = {
      workspaceId: 'folder:p',
      at: { kind: 'terminal', handle: 'term_9', pane: 'tab:leaf' },
      address: 'term_9'
    }
    const stopped = { workspaceId: 'folder:q', at: null, address: 'term_stale' }
    const read = parseHomeRecord(JSON.stringify({ projects: { P: lead, Q: stopped } }))
    expect(read.projects.P?.at).toEqual(lead.at)
    expect(parseHomeRecord(serializeHomeRecord(read)).projects.P?.at).toEqual(lead.at)
    expect(read.projects.Q?.address).toBeNull()
  })
})
