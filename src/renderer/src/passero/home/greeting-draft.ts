import { useState } from 'react'
import type { AgentPick } from './new-chat-launch'
import type { NewChatMode } from './NewChatComposer'

type GreetingDraft = { mode: NewChatMode; pick: AgentPick | undefined; command: string }

const draftsAcrossRemounts = new Map<string, Partial<GreetingDraft>>()

export function useGreetingDraft<K extends keyof GreetingDraft>(
  key: string | undefined,
  field: K,
  initial: GreetingDraft[K]
): [GreetingDraft[K], (next: GreetingDraft[K]) => void] {
  const [value, setValue] = useState<GreetingDraft[K]>(
    () => (key !== undefined ? draftsAcrossRemounts.get(key)?.[field] : undefined) ?? initial
  )
  const update = (next: GreetingDraft[K]): void => {
    if (key !== undefined) {
      draftsAcrossRemounts.set(key, { ...draftsAcrossRemounts.get(key), [field]: next })
    }
    setValue(next)
  }
  return [value, update]
}

export function forgetGreetingDraft(key: string | undefined): void {
  if (key !== undefined) {
    draftsAcrossRemounts.delete(key)
  }
}
