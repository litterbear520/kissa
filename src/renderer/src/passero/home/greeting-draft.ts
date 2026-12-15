import { useState } from 'react'
import type { AgentPick } from './new-chat-launch'
import type { NewChatMode } from './NewChatComposer'

type GreetingDraft = { mode: NewChatMode; pick: AgentPick | undefined; command: string }

// A workspace's greeting can remount while it shows (a paired host's sync replaces its empty group); what was chosen
// and typed stays here until a launch from it succeeds. A chat prompt keeps its own draft in the composer's store.
const drafts = new Map<string, Partial<GreetingDraft>>()

/** One field of the greeting's draft: kept across remounts under `key`, plain component state without one. */
export function useGreetingDraft<K extends keyof GreetingDraft>(
  key: string | undefined,
  field: K,
  initial: GreetingDraft[K]
): [GreetingDraft[K], (next: GreetingDraft[K]) => void] {
  const [value, setValue] = useState<GreetingDraft[K]>(
    () => (key !== undefined ? drafts.get(key)?.[field] : undefined) ?? initial
  )
  const update = (next: GreetingDraft[K]): void => {
    if (key !== undefined) {
      drafts.set(key, { ...drafts.get(key), [field]: next })
    }
    setValue(next)
  }
  return [value, update]
}

export function forgetGreetingDraft(key: string | undefined): void {
  if (key !== undefined) {
    drafts.delete(key)
  }
}
