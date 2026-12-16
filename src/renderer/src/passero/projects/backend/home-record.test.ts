import { describe, expect, it } from 'vitest'
import {
  EMPTY_RECORD,
  parseHomeRecord,
  serializeHomeRecord,
  withLeadAt,
  withResolved,
  type LeadRecord
} from './home-record'

describe('state.json resolved marks', () => {
  it('reads a missing or broken file as nothing resolved', () => {
    expect(parseHomeRecord(null).resolved).toEqual({})
    expect(parseHomeRecord('{ not json').resolved).toEqual({})
    expect(parseHomeRecord('{"resolved": "w1"}').resolved).toEqual({})
    expect(parseHomeRecord('{"resolved": {"w1": 5, "w2": "x", "": 3, "w3": -1}}').resolved).toEqual(
      { w1: 5 }
    )
  })

  it('keeps an id-only list from the first format resolved', () => {
    expect(parseHomeRecord('{"resolved": ["w1", 7, "", "w1"]}').resolved).toEqual({
      w1: Number.MAX_SAFE_INTEGER
    })
  })

  it('marks once however often it is clicked, and reopening takes the mark away', () => {
    const once = withResolved(EMPTY_RECORD, 'w1', 100)
    expect(withResolved(once, 'w1', 100)).toBe(once)
    expect(once.resolved).toEqual({ w1: 100 })
    const reopened = withResolved(once, 'w1', null)
    expect(reopened.resolved).toEqual({})
    expect(withResolved(reopened, 'w1', null)).toBe(reopened)
  })

  it('survives a write and read back', () => {
    const record = withResolved(withResolved(EMPTY_RECORD, 'w1', 100), 'w2', 200)
    expect(parseHomeRecord(serializeHomeRecord(record)).resolved).toEqual({ w1: 100, w2: 200 })
  })
})

describe('a Lead that starts again', () => {
  const lead: LeadRecord = {
    workspaceId: 'folder:1',
    launch: { agent: 'claude', model: null, effort: null, surface: 'chat' },
    address: 'orca_session_id:a',
    terminal: null,
    tabId: 'tab-a',
    former: ['term_old'],
    runs: ['run1']
  }

  it('keeps every address it answered at, so the Workers it started stay with it', () => {
    const stopped = withLeadAt(lead, { address: null, terminal: null, tabId: null })
    const again = withLeadAt(stopped, {
      address: 'orca_session_id:b',
      terminal: null,
      tabId: 'tab-b'
    })
    expect(again.former).toEqual(['term_old', 'orca_session_id:a'])
    expect(again.address).toBe('orca_session_id:b')
    const read = parseHomeRecord(
      serializeHomeRecord({ ...EMPTY_RECORD, projects: { p: { ...blank(), ...again } } })
    )
    expect(read.projects.p.former).toEqual(['term_old', 'orca_session_id:a'])
    expect(read.projects.p.runs).toEqual(['run1'])
  })

  function blank() {
    return {
      glyph: { icon: 'box' as const, color: '#3fb6a8' },
      worker: lead.launch,
      pinned: false,
      archived: false,
      createdAt: 0
    }
  }
})
