import type React from 'react'
import { useRef } from 'react'
import {
  ArrowUp,
  CircleAlert,
  Check,
  ChevronRight,
  LoaderCircle,
  MessageSquare,
  Mic,
  Square
} from 'lucide-react'
import { useNativeChatDictation } from '@/components/native-chat/composer/editor/use-native-chat-dictation'
import { useTranslate } from '@/i18n/use-translate'
import { ItemStatusIcon } from '../glyphs'
import type { AskOption, WorkItem } from '../model'
import { askKey, feedbackActions } from '../home-feedback'
import { homeActions, ownerOfRoute, useHomeStore } from '../store'
import { openWorkerTab } from '../navigation'
import { AgentMark, useOwnerLabel } from './panel-parts'
import './panel.css'

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

export function DecisionCard({
  item,
  compact = false
}: {
  item: WorkItem
  compact?: boolean
}): React.JSX.Element | null {
  const t = useTranslate()
  const ask = item.ask
  const key = askKey(item)
  const sendState = useHomeStore((s) => s.answerStates[key])
  if (!ask) {
    return null
  }
  const open = (): void => openWorkerTab(item.id)
  if (ask.picked === null && item.status === 'done') {
    return (
      <div data-hp="card" data-done="true">
        <div data-hp="sum">
          <ItemStatusIcon status="done" size={13} />
          <span data-hp="grow">{ask.question}</span>
          <span data-hp="dim">
            {t('passero.homePanel.card.resolvedUnpicked', 'Resolved, nothing picked')}
          </span>
        </div>
      </div>
    )
  }
  if (ask.picked !== null) {
    const own = ask.picked === 'own'
    const skipped = own && !ask.ownAnswer
    const answer = skipped
      ? t('passero.homePanel.card.skipped', 'Skipped, the Worker decides')
      : own
        ? ask.ownAnswer
        : ask.options[ask.picked]?.label
    const detail = skipped
      ? t('passero.homePanel.card.nothingPicked', 'Nothing picked')
      : own
        ? t('passero.homePanel.card.ownAnswer', 'Your own words')
        : ask.options[ask.picked]?.detail
    return (
      <div data-hp="card" data-done="true" role="button" tabIndex={0} onClick={open}>
        <div data-hp="sum">
          <MessageSquare size={13} />
          <span data-hp="grow">{ask.question}</span>
          <ChevronRight size={13} />
        </div>
        <div data-hp="pick">
          <span data-hp="kk">{own ? 'D' : LETTERS[ask.picked]}</span>
          <div>
            <div data-hp="t">{answer}</div>
            <div data-hp="d">{detail}</div>
          </div>
          <span data-hp="ok">
            {sendState === 'sending' ? (
              <LoaderCircle
                size={15}
                className="animate-spin"
                aria-label={t('passero.homePanel.card.sending', 'Sending')}
              />
            ) : (
              <Check size={15} />
            )}
          </span>
        </div>
      </div>
    )
  }
  return (
    <div data-hp="card" data-live="true">
      <SourceLine item={item} compact={compact} />
      <div data-hp="q">{ask.question}</div>
      {ask.context ? <div data-hp="why">{ask.context}</div> : null}
      {ask.options.map((option, i) => (
        <OptionRow
          key={option.label}
          option={option}
          letter={LETTERS[i]}
          recommended={ask.recommended === i}
          onPick={() => homeActions.pick(item.id, i, undefined, ask.id)}
        />
      ))}
      <OwnAnswerRow
        itemId={item.id}
        askId={ask.id}
        draftKey={key}
        letter={LETTERS[ask.options.length]}
      />
      {sendState === 'failed' ? (
        <div data-hp="unsent" role="alert">
          <CircleAlert size={13} />
          {t('passero.homePanel.card.notSent', 'Not sent')}
        </div>
      ) : null}
    </div>
  )
}

function SourceLine({ item, compact }: { item: WorkItem; compact: boolean }): React.JSX.Element {
  const here = useHomeStore((s) => ownerOfRoute(s.route))
  const shown = useHomeStore((s) => s.activeTab[item.owner] === item.id)
  const owner = useOwnerLabel(item)
  return (
    <button
      type="button"
      data-hp="from"
      aria-current={here === item.owner && shown ? 'page' : undefined}
      onClick={() => openWorkerTab(item.id)}
    >
      <ItemStatusIcon status={item.status} size={12} />
      <AgentMark item={item} />
      <span>{item.title}</span>
      {compact || here !== item.owner ? <span data-hp="dim">· {owner}</span> : null}
    </button>
  )
}

function OptionRow({
  option,
  letter,
  recommended,
  onPick
}: {
  option: AskOption
  letter: string
  recommended: boolean
  onPick: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const notes = [
    ...option.pros.map((text) => ['pro', '+', text] as const),
    ...option.cons.map((text) => ['con', '−', text] as const),
    ...option.warnings.map((text) => ['warn', '!', text] as const)
  ]
  return (
    <button type="button" data-hp="opt" onClick={onPick}>
      <span data-hp="kk">{letter}</span>
      <div>
        <div data-hp="t">
          {option.label}
          {recommended ? (
            <span data-hp="rec">{t('passero.homePanel.card.recommended', 'Recommended')}</span>
          ) : null}
        </div>
        {option.detail ? <div data-hp="d">{option.detail}</div> : null}
        {notes.map(([kind, mark, text]) => (
          <div key={`${kind}:${text}`} data-hp="pc">
            <span data-hp="pm" data-kind={kind}>
              {mark}
            </span>
            {text}
          </div>
        ))}
      </div>
    </button>
  )
}

function OwnAnswerRow({
  itemId,
  askId,
  draftKey,
  letter
}: {
  itemId: string
  askId: string | undefined
  draftKey: string
  letter: string
}): React.JSX.Element {
  const t = useTranslate()
  const input = useRef<HTMLInputElement>(null)
  const draft = useHomeStore((s) => s.drafts[draftKey] ?? '')
  const setDraft = (text: string): void => feedbackActions.setDraft(draftKey, text)
  // The draft stays until the backend confirms the answer, so a failed send keeps the words.
  const submit = (): void => {
    const text = draft.trim()
    if (text) {
      homeActions.pick(itemId, 'own', text, askId)
    }
  }
  return (
    <div data-hp="own">
      <span data-hp="kk">{letter}</span>
      <input
        ref={input}
        value={draft}
        placeholder={t('passero.homePanel.card.ownPlaceholder', 'Answer or ask in your own words')}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
            e.preventDefault()
            submit()
          }
        }}
      />
      <VoiceButton input={input} />
      {draft.trim() ? (
        <button
          type="button"
          data-hp="send"
          aria-label={t('passero.homePanel.card.send', 'Send')}
          onClick={submit}
        >
          <ArrowUp size={13} />
        </button>
      ) : (
        <button
          type="button"
          data-hp="btn"
          onClick={() => homeActions.pick(itemId, 'own', undefined, askId)}
        >
          {t('passero.homePanel.card.skip', 'Skip')}
        </button>
      )}
    </div>
  )
}

/** Upstream's dictation into the answer field: off (disabled) until voice is turned on in Settings. */
function VoiceButton({
  input
}: {
  input: React.RefObject<HTMLInputElement | null>
}): React.JSX.Element {
  const t = useTranslate()
  const dictation = useNativeChatDictation(input, false)
  const holds = dictation.isDictationHoldMode && !dictation.dictationDisabled
  return (
    <button
      type="button"
      data-hp="ibtn lg"
      aria-label={t('passero.homePanel.card.voice', 'Voice')}
      aria-pressed={dictation.isDictating}
      disabled={dictation.dictationDisabled}
      onClick={holds ? undefined : dictation.toggleDictation}
      onPointerDown={(e) => {
        if (holds) {
          e.preventDefault()
          dictation.startHoldDictation()
        }
      }}
      onPointerUp={holds ? dictation.stopHoldDictation : undefined}
      onPointerCancel={holds ? dictation.stopHoldDictation : undefined}
    >
      {dictation.isDictating ? <Square size={12} className="fill-current" /> : <Mic size={14} />}
    </button>
  )
}
