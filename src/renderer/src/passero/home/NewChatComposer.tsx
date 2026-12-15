import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import { ArrowUp, Check, ChevronDown, MessageSquare, SquareTerminal } from 'lucide-react'
import { useAppStore } from '@/store'
import { isWindowsDesktopClient } from '@/lib/files/os-open/windows-path-access'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { AgentIcon } from '@/components/agent/icons/AgentIcon'
import { PasseroLaunchModelPicker } from '@/passero/model-picker/PasseroLaunchModelPicker'
import { PasseroPlusMenu } from '@/passero/composer/PasseroPlusMenu'
import {
  AgentLaunchPromptComposer,
  agentLaunchPromptScopeKey
} from '@/components/agent/AgentLaunchPromptComposer'
import { OpenAgentSettingsMenuItem } from '@/components/agent/launch-menu/OpenAgentSettingsMenuItem'
import type { NewTabAgentMenuModel } from '@/components/agent/launch-menu/new-tab-agent-menu-model'
import type { NativeChatComposerHandle } from '@/components/native-chat/composer/native-chat-composer-types'
import { readNativeChatComposerDraft } from '@/components/native-chat/drafts/native-chat-composer-draft-store'
import { getAgentLabel } from '@/lib/agent-catalog/agent-catalog'
import { runtimeEnvironmentIdOrLocalUnlessTwin } from '@/lib/workspace/ownership/worktree-runtime-owner'
import {
  agentPickerEntriesFromRows,
  type AgentPickerEntry
} from '../../../../shared/agent-launch/picker/agent-launch-picker'
import {
  agentMenuRowSupportsChat,
  type NewTabAgentMenuRow
} from '../../../../shared/agent-launch/picker/agent-launch-picker-rows'
import { listAgentMenuRows } from '../../../../shared/agent-launch/picker/agent-launch-picker-listing'
import type { TuiAgent } from '../../../../shared/agent-launch/catalog/tui-agent'
import { TUI_AGENT_CONFIG } from '../../../../shared/agent-launch/catalog/tui-agent-config'
import {
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import type { AgentPick, NewChatLaunch, NewChatPlusAction } from './new-chat-launch'
import {
  moveUnsentPromptToScope,
  settleGreetingDraftLaunch,
  useGreetingDraft,
  writeLaunchPrompt
} from './greeting-draft'

export type NewChatMode = { kind: 'chat' } | { kind: 'cli'; agent: TuiAgent } | { kind: 'terminal' }

const NO_ROWS: readonly NewTabAgentMenuRow[] = []

function settledRows(model: NewTabAgentMenuModel): readonly NewTabAgentMenuRow[] {
  return model.state === 'settled' ? model.rows : NO_ROWS
}

function defaultAgent(
  rows: readonly NewTabAgentMenuRow[],
  saved: TuiAgent | 'blank' | null | undefined
): TuiAgent {
  if (
    saved &&
    saved !== 'blank' &&
    (rows.length === 0 || rows.some((row) => row.agent === saved))
  ) {
    return saved
  }
  return (
    rows.find((row) => row.kind === 'chat' && !row.setup)?.agent ??
    listAgentMenuRows(rows)[0]?.agent ??
    'claude'
  )
}

function promptEntry(
  agent: TuiAgent,
  rows: readonly NewTabAgentMenuRow[],
  worktreeId: string | undefined,
  executionHostId: ExecutionHostId | undefined
): AgentPickerEntry {
  const own = rows.filter((row) => row.agent === agent)
  const [entry] = agentPickerEntriesFromRows(
    own.length > 0 ? own : [{ kind: 'cli', agent, executionHostId }],
    [],
    () => ({ terminal: {}, structured: {} }),
    getAgentLabel,
    null
  )
  return worktreeId ? { ...entry, worktreeId } : entry
}

function readPrompt(entry: AgentPickerEntry): string {
  return readNativeChatComposerDraft(agentLaunchPromptScopeKey(entry)).text
}

function writePrompt(entry: AgentPickerEntry, text: string): void {
  writeLaunchPrompt(agentLaunchPromptScopeKey(entry), text)
}

const CHIP_ICON = 'size-3.5'

export function NewChatComposer({
  draftKey,
  model,
  filesWorktreeId,
  executionHostId,
  mode,
  onModeChange,
  pick,
  onPickChange,
  chips,
  launch,
  plusDisabled,
  sendDisabled = false
}: {
  draftKey: string | undefined
  model: NewTabAgentMenuModel
  filesWorktreeId: string | undefined
  executionHostId: ExecutionHostId | undefined
  mode: NewChatMode
  onModeChange: (mode: NewChatMode) => void
  pick: AgentPick | undefined
  onPickChange: (pick: AgentPick) => void
  chips: ReactNode
  launch: (launch: NewChatLaunch) => boolean | Promise<boolean>
  plusDisabled: { browser: boolean; changes: boolean }
  sendDisabled?: boolean
}): React.JSX.Element {
  const t = useTranslate()
  const savedDefault = useAppStore((state) => state.settings?.defaultTuiAgent)
  const configuredShell = useAppStore((state) =>
    isWindowsDesktopClient()
      ? state.settings?.terminalWindowsShell
      : state.settings?.terminalDefaultShell
  )
  const shellName =
    configuredShell
      ?.split(/[\\/]/)
      .pop()
      ?.replace(/\.exe$/i, '') || t('passero.home.defaultShell', 'Default shell')
  const rows = settledRows(model)
  const chatAgent = pick?.agent ?? defaultAgent(rows, savedDefault)
  const agent = mode.kind === 'cli' ? mode.agent : chatAgent
  const surface: 'chat' | 'terminal' =
    mode.kind === 'chat' &&
    (model.state !== 'settled' ||
      rows.some((row) => row.agent === agent && agentMenuRowSupportsChat(row)))
      ? 'chat'
      : 'terminal'
  const entry = useMemo(
    () => promptEntry(agent, rows, filesWorktreeId, executionHostId),
    [agent, rows, filesWorktreeId, executionHostId]
  )
  const promptScope = agentLaunchPromptScopeKey(entry)
  if (mode.kind !== 'terminal') {
    // The upstream editor takes its document only when created, so the draft moves before the box renders.
    moveUnsentPromptToScope(draftKey, promptScope)
  }
  const attachNeedsSession = useAppStore(
    (state) =>
      runtimeEnvironmentIdOrLocalUnlessTwin(state, entry.worktreeId) !== null ||
      parseExecutionHostId(executionHostId)?.kind === 'runtime'
  )
  const composerRef = useRef<NativeChatComposerHandle>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const commandRef = useRef<HTMLTextAreaElement>(null)
  const [command, setCommand] = useGreetingDraft(draftKey, 'command', '')
  const launchInFlightRef = useRef(false)
  const [starting, setStarting] = useGreetingDraft(draftKey, 'launching', false)
  const blocked = sendDisabled || starting
  const cliAgents = useMemo(
    () => [...new Set(listAgentMenuRows(rows).map((row) => row.agent))],
    [rows]
  )

  useEffect(() => {
    if (mode.kind === 'terminal') {
      commandRef.current?.focus()
    } else {
      composerRef.current?.focus({ caretAtEnd: true })
    }
  }, [mode.kind])

  const changeAgent = (nextMode: NewChatMode, nextPick: AgentPick | undefined): void => {
    const nextAgent = nextMode.kind === 'cli' ? nextMode.agent : (nextPick?.agent ?? chatAgent)
    const text = mode.kind === 'terminal' ? command : readPrompt(entry)
    if (nextMode.kind === 'terminal') {
      setCommand(text)
      if (mode.kind !== 'terminal') {
        writePrompt(entry, '')
      }
    } else {
      const next = promptEntry(nextAgent, rows, filesWorktreeId, executionHostId)
      const moves = agentLaunchPromptScopeKey(next) !== agentLaunchPromptScopeKey(entry)
      // Another launcher's unsent prompt for that agent is kept; this text then stays with its own.
      const carries = Boolean(text) && !readPrompt(next)
      if ((moves || mode.kind === 'terminal') && carries) {
        writePrompt(next, text)
      }
      if (moves && mode.kind !== 'terminal' && carries) {
        writePrompt(entry, '')
      }
    }
    if (nextPick) {
      onPickChange(nextPick)
    }
    onModeChange(nextMode)
  }

  const startLaunch = (request: NewChatLaunch): Promise<boolean> => {
    if (blocked || launchInFlightRef.current) {
      return Promise.resolve(false)
    }
    launchInFlightRef.current = true
    setStarting(true)
    const sent =
      request.kind === 'agent'
        ? command.trim()
        : request.kind === 'terminal' && request.command
          ? request.command
          : null
    return Promise.resolve(launch(request))
      .catch(() => false)
      .then((launched) => {
        launchInFlightRef.current = false
        if (draftKey !== undefined) {
          settleGreetingDraftLaunch(draftKey, launched ? sent : null)
        } else {
          setStarting(false)
          if (launched && request.kind === 'terminal' && request.command) {
            setCommand('')
          }
        }
        return launched
      })
  }

  const launchAgent = (prompt: string): Promise<boolean> =>
    startLaunch({
      kind: 'agent',
      agent,
      surface,
      prompt,
      executionHostId: entry.rows[0]?.executionHostId ?? executionHostId,
      pick: pick?.agent === agent ? pick : undefined
    })

  const runPlusAction = (action: NewChatPlusAction): void => {
    void startLaunch(action === 'terminal' ? { kind: 'terminal', command: '' } : { kind: action })
  }

  const send = (): void => {
    if (mode.kind === 'terminal') {
      void startLaunch({ kind: 'terminal', command: command.trim() })
      return
    }
    if (!blocked) {
      composerRef.current?.submit?.()
    }
  }

  const placeholder =
    mode.kind === 'terminal'
      ? t('passero.home.placeholderTerminal', 'Type a command; Enter runs it in a new terminal')
      : mode.kind === 'cli'
        ? t(
            'passero.home.placeholderCli',
            'First message for {{agent}}; starts {{command}} in a terminal',
            { agent: getAgentLabel(mode.agent), command: TUI_AGENT_CONFIG[mode.agent].detectCmd }
          )
        : t(
            'passero.home.placeholderChat',
            'What should we do? @ to reference files, / for commands'
          )

  const modeLabel =
    mode.kind === 'chat'
      ? t('passero.home.modeChat', 'Chat')
      : mode.kind === 'terminal'
        ? t('passero.home.modeTerminal', 'Terminal')
        : getAgentLabel(mode.agent)
  const modeIcon =
    mode.kind === 'chat' ? (
      <MessageSquare className={CHIP_ICON} />
    ) : mode.kind === 'terminal' ? (
      <SquareTerminal className={CHIP_ICON} />
    ) : (
      <AgentIcon agent={mode.agent} size={14} />
    )
  const checked = (on: boolean): ReactNode => (on ? <Check className="ml-auto size-3.5" /> : null)

  return (
    <>
      <div
        ref={cardRef}
        className="rounded-xl border border-chat-composer-border bg-chat-composer-surface p-2 shadow-xs [&_.group\/composer]:border-transparent [&_.group\/composer]:bg-transparent [&_.group\/composer]:shadow-none [&_[contenteditable]]:min-h-14 [&_[data-composer-actions]]:!hidden"
      >
        {mode.kind === 'terminal' ? (
          <textarea
            ref={commandRef}
            value={command}
            readOnly={starting}
            rows={3}
            placeholder={placeholder}
            onChange={(event) => setCommand(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault()
                send()
              }
            }}
            className="w-full resize-none bg-transparent px-2.5 py-2 font-mono text-sm text-foreground outline-none placeholder:text-muted-foreground scrollbar-sleek"
          />
        ) : (
          <AgentLaunchPromptComposer
            key={promptScope}
            entry={entry}
            composerRef={composerRef}
            disabled={blocked}
            placeholder={placeholder}
            onLaunch={launchAgent}
            refusalToldByCaller
          />
        )}
        <div className="flex items-center gap-1 pt-1">
          <PasseroPlusMenu
            variant="ghost-muted"
            side="bottom"
            attachDisabled={mode.kind === 'terminal' || attachNeedsSession}
            onAttach={() =>
              cardRef.current
                ?.querySelector<HTMLButtonElement>('[data-composer-actions] button')
                ?.click()
            }
            workspace={{
              run: runPlusAction,
              terminalDisabled: blocked,
              browserDisabled: plusDisabled.browser || blocked,
              changesDisabled: plusDisabled.changes || blocked
            }}
          />
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost-muted" size="xs">
                {modeIcon}
                {modeLabel}
                <ChevronDown className="size-3 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <DropdownMenuItem onSelect={() => changeAgent({ kind: 'chat' }, undefined)}>
                <MessageSquare />
                {t('passero.home.modeChat', 'Chat')}
                {checked(mode.kind === 'chat')}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => changeAgent({ kind: 'terminal' }, undefined)}>
                <SquareTerminal />
                {t('passero.home.modeTerminal', 'Terminal')}
                {checked(mode.kind === 'terminal')}
              </DropdownMenuItem>
              {cliAgents.map((cli) => (
                <DropdownMenuItem
                  key={cli}
                  onSelect={() => changeAgent({ kind: 'cli', agent: cli }, undefined)}
                >
                  <AgentIcon agent={cli} size={16} />
                  {getAgentLabel(cli)}
                  {checked(mode.kind === 'cli' && mode.agent === cli)}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <OpenAgentSettingsMenuItem />
            </DropdownMenuContent>
          </DropdownMenu>
          <span className="flex-1" />
          <Button
            type="button"
            variant="composer-primary"
            size="icon-sm"
            disabled={blocked}
            aria-label={t('passero.home.send', 'Send')}
            onClick={send}
          >
            <ArrowUp />
          </Button>
        </div>
      </div>
      <div className="mt-2.5 flex min-w-0 items-center gap-1 px-1">
        <div className="flex min-w-0 items-center gap-0.5">{chips}</div>
        <span className="flex-1" />
        {mode.kind === 'terminal' ? (
          <span className="truncate px-2 text-xs text-muted-foreground">{shellName}</span>
        ) : (
          <div className="min-w-0 max-w-72">
            <PasseroLaunchModelPicker
              model={model}
              agent={agent}
              value={pick?.agent === agent ? pick.draft : undefined}
              cli={surface === 'terminal'}
              worktreeId={filesWorktreeId}
              onPick={(picked, draft, pickedEntry, pickedSurface) =>
                changeAgent(
                  pickedSurface === 'terminal' || (!pickedSurface && mode.kind === 'cli')
                    ? { kind: 'cli', agent: picked }
                    : { kind: 'chat' },
                  {
                    agent: picked,
                    ...(draft ? { draft } : {}),
                    ...(pickedEntry ? { entry: pickedEntry } : {})
                  }
                )
              }
            />
          </div>
        )}
      </div>
    </>
  )
}
