import { useState } from 'react'
import { create } from 'zustand'
import type { AgentPick } from './new-chat-launch'
import type { NewChatMode } from './NewChatComposer'
import type { NewChatPlace } from './new-chat-target'

type GreetingDraft = {
  mode: NewChatMode
  pick: AgentPick | undefined
  command: string
  chosen: NewChatPlace | null
  launching: boolean
}

export const useDraftsAcrossRemounts = create<Record<string, Partial<GreetingDraft>>>(() => ({}))

export function setGreetingDraftField<K extends keyof GreetingDraft>(
  key: string,
  field: K,
  value: GreetingDraft[K]
): void {
  useDraftsAcrossRemounts.setState((drafts) => ({ [key]: { ...drafts[key], [field]: value } }))
}

export function useGreetingDraft<K extends keyof GreetingDraft>(
  key: string | undefined,
  field: K,
  initial: GreetingDraft[K]
): [GreetingDraft[K], (next: GreetingDraft[K]) => void] {
  const [local, setLocal] = useState<GreetingDraft[K]>(initial)
  const kept = useDraftsAcrossRemounts((drafts) =>
    key === undefined ? undefined : drafts[key]?.[field]
  )
  const update = (next: GreetingDraft[K]): void => {
    if (key === undefined) {
      setLocal(next)
    } else {
      setGreetingDraftField(key, field, next)
    }
  }
  return [key === undefined ? local : (kept ?? initial), update]
}

/** Ends a launch from the draft under `key`; a sent command clears the draft only while the box still holds it. */
export function settleGreetingDraftLaunch(key: string | undefined, sent: string | null): void {
  if (key === undefined) {
    return
  }
  const drafts = useDraftsAcrossRemounts.getState()
  const draft = drafts[key]
  if (!draft) {
    return
  }
  if (sent !== null && (draft.command ?? '').trim() === sent) {
    const { [key]: _sent, ...others } = drafts
    useDraftsAcrossRemounts.setState(others, true)
  } else {
    setGreetingDraftField(key, 'launching', false)
  }
}
