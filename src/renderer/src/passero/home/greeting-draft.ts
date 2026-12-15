import { useState } from 'react'
import { create } from 'zustand'
import {
  readNativeChatComposerDraft,
  updateNativeChatComposerDraft
} from '@/components/native-chat/drafts/native-chat-composer-draft-store'
import { promptTextContent } from '@/components/native-chat/composer/editor/native-chat-prompt-document-text'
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

const lastPromptScopeByDraft = new Map<string, string>()

export function writeLaunchPrompt(scope: string, text: string): void {
  updateNativeChatComposerDraft(scope, { text, document: promptTextContent(text) }, 'immediate')
}

export function moveUnsentPromptToScope(key: string | undefined, scope: string): void {
  if (key === undefined) {
    return
  }
  const from = lastPromptScopeByDraft.get(key)
  const draft = from === undefined || from === scope ? null : readNativeChatComposerDraft(from)
  if (from !== undefined && draft?.text) {
    if (readNativeChatComposerDraft(scope).text) {
      return
    }
    const { text, document, pastedTextFiles, images } = draft
    updateNativeChatComposerDraft(scope, { text, document, pastedTextFiles, images }, 'immediate')
    updateNativeChatComposerDraft(from, { text: '', images: [] }, 'immediate')
  }
  lastPromptScopeByDraft.set(key, scope)
}

export function clearGreetingDraft(key: string): void {
  lastPromptScopeByDraft.delete(key)
  const { [key]: _cleared, ...others } = useDraftsAcrossRemounts.getState()
  useDraftsAcrossRemounts.setState(others, true)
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
    clearGreetingDraft(key)
  } else {
    setGreetingDraftField(key, 'launching', false)
  }
}
