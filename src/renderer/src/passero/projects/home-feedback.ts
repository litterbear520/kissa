import type { OwnerKey, WorkItem } from './model'
import { useHomeStore } from './store'

export type AnswerState = 'sending' | 'failed'

export type SavedField = 'name' | 'instructions' | 'memory' | 'goal' | 'lead' | 'worker'

/** One question's key: a second question from the same Worker is a new card with its own draft. */
export function askKey(item: Pick<WorkItem, 'id' | 'ask'>): string {
  return `${item.id}\n${item.ask?.id ?? item.ask?.question ?? ''}`
}

export function saveKey(owner: OwnerKey, field: SavedField): string {
  return `${owner}:${field}`
}

function without<T>(record: Record<string, T>, key: string): Record<string, T> {
  const next = { ...record }
  delete next[key]
  return next
}

export const feedbackActions = {
  setDraft(key: string, text: string): void {
    useHomeStore.setState((s) => ({
      drafts: text ? { ...s.drafts, [key]: text } : without(s.drafts, key)
    }))
  },
  /** The backend calls these three around sending a picked answer. */
  answerSending(id: string): void {
    useHomeStore.setState((s) => {
      const item = s.items[id]
      return item ? { answerStates: { ...s.answerStates, [askKey(item)]: 'sending' } } : {}
    })
  },
  answerSent(id: string): void {
    useHomeStore.setState((s) => {
      const item = s.items[id]
      if (!item) {
        return {}
      }
      const key = askKey(item)
      return { answerStates: without(s.answerStates, key), drafts: without(s.drafts, key) }
    })
  },
  /** Puts the question back open with what the user wrote, so nothing typed is lost. */
  answerFailed(id: string): void {
    useHomeStore.setState((s) => {
      const item = s.items[id]
      if (!item?.ask) {
        return {}
      }
      const key = askKey(item)
      const typed = item.ask.picked === 'own' ? item.ask.ownAnswer : undefined
      return {
        items: {
          ...s.items,
          [id]: {
            ...item,
            status: 'decide',
            ask: { ...item.ask, picked: null, ownAnswer: undefined }
          }
        },
        answerStates: { ...s.answerStates, [key]: 'failed' },
        drafts: typed ? { ...s.drafts, [key]: typed } : s.drafts
      }
    })
  },
  /** The backend sets the reason a Project field was not written, and clears it once one is. */
  setSaveError(owner: OwnerKey, field: SavedField, message: string | null): void {
    useHomeStore.setState((s) => {
      const key = saveKey(owner, field)
      return {
        saveErrors: message ? { ...s.saveErrors, [key]: message } : without(s.saveErrors, key)
      }
    })
  }
}
