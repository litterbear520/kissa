import { expect, it } from 'vitest'
import { askKey, feedbackActions } from './home-feedback'
import { useHomeStore } from './store'
import type { WorkItem } from './model'

it('lets a late result of an older question leave the newer question on the card alone', () => {
  const ask = (id: string): WorkItem['ask'] => ({
    id,
    question: id,
    options: [],
    recommended: null,
    picked: null
  })
  const item: WorkItem = {
    id: 'd',
    owner: 'router',
    kind: 'worker',
    title: 'T',
    summary: '',
    origin: '',
    status: 'decide',
    updatedAt: 0,
    unread: false,
    repo: null,
    host: '',
    agent: 'codex',
    model: null,
    effort: null,
    surface: 'terminal',
    todo: [],
    messages: [],
    ask: ask('q2'),
    file: null,
    session: null
  }
  const q1 = askKey({ id: 'd', ask: ask('q1') })
  const q2 = askKey(item)
  useHomeStore.setState({ items: { d: item }, drafts: { [q2]: 'typing' }, answerStates: {} })
  feedbackActions.answerSending(q1)
  feedbackActions.answerSent(q1)
  feedbackActions.answerFailed('d', 'q1')
  const s = useHomeStore.getState()
  expect(s.drafts).toEqual({ [q2]: 'typing' })
  expect(s.answerStates).toEqual({})
  expect(s.items.d).toBe(item)
})
