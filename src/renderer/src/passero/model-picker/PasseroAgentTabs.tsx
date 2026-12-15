import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode
} from 'react'
import { SquareTerminal } from 'lucide-react'
import { AgentVariantIcon } from '@/components/agent/icons/AgentVariantIcon'
import { AgentDefaultContextMenu } from '@/components/agent/agent-combobox-items'
import type { AgentPickerAgentRail } from '@/components/agent/AgentPickerAgentRail'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import './model-picker.css'

/** Whole 32px rows inside the list's 5px inset: seven rows, under the prototype's 236px cap. */
export const MODEL_LIST_PX = 7 * 32 + 2 * 5

type RailProps = ComponentProps<typeof AgentPickerAgentRail>

const focusSearch = (from: Element): boolean => {
  const search = from
    .closest('[data-agent-launch-picker]')
    ?.querySelector<HTMLElement>('[cmdk-input]:not(:disabled), [data-agent-picker-blank-terminal]')
  search?.focus({ preventScroll: true })
  return Boolean(search)
}

export function PasseroAgentTabs({
  paneRef,
  searchRef,
  entries,
  pane,
  blankTerminal,
  defaultAgent,
  onSetDefault,
  onSelect,
  matchingAgents,
  onLeaveUp,
  agentDisabledReason
}: RailProps): React.JSX.Element {
  const t = useTranslate()
  const tablist = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  // The picker keeps the height it opened at; a pending-switch notice or catalog warning shrinks the
  // list instead of moving the tabs under the pointer.
  const [frozen, setFrozen] = useState(false)
  useLayoutEffect(() => {
    const picker = body.current?.closest<HTMLElement>('[data-agent-launch-picker]')
    if (!picker) {
      return
    }
    // Frozen once the effort section has laid out under the list, so the list keeps its full height.
    const freeze = () => {
      if (!picker.scrollHeight || !picker.querySelector('[data-passero-level]')) {
        return false
      }
      // The natural height as a basis that still shrinks to the room the popover has.
      picker.style.flex = `0 1 ${picker.scrollHeight}px`
      setFrozen(true)
      return true
    }
    if (freeze()) {
      return
    }
    const observer = new ResizeObserver(() => {
      if (freeze()) {
        observer.disconnect()
      }
    })
    observer.observe(picker)
    return () => observer.disconnect()
  }, [])
  // Many agents overflow the row; the one shown stays in view.
  useEffect(() => {
    tablist.current
      ?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [pane])
  return (
    <div ref={body} className={frozen ? 'flex min-h-0 flex-1 flex-col' : 'flex shrink-0 flex-col'}>
      <div
        ref={tablist}
        role="tablist"
        aria-orientation="horizontal"
        aria-label={t('agentPicker.agents', 'Agents')}
        data-passero-agent-tabs=""
        className="flex shrink-0 items-end gap-0.5 overflow-x-auto overflow-y-hidden scrollbar-none border-b border-border px-2 pt-2"
        onFocus={(event) => {
          if (event.target instanceof HTMLElement && event.target.matches('[role="tab"]')) {
            event.target.scrollIntoView({ block: 'nearest', inline: 'nearest' })
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            return
          }
          // The menu would read these keys as typeahead and item moves.
          event.stopPropagation()
          const tabs = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')]
          const index = event.target instanceof HTMLElement ? tabs.indexOf(event.target) : -1
          const move = (next: number) => {
            event.preventDefault()
            tabs[(next + tabs.length) % tabs.length]?.focus()
          }
          if (onLeaveUp && (event.key === 'ArrowUp' || (event.key === 'Tab' && event.shiftKey))) {
            event.preventDefault()
            onLeaveUp()
          } else if (event.key === 'ArrowRight') {
            move(index + 1)
          } else if (event.key === 'ArrowLeft') {
            move(index - 1)
          } else if (event.key === 'Home') {
            move(0)
          } else if (event.key === 'End') {
            move(tabs.length - 1)
          } else if (
            (event.key === 'ArrowDown' || (event.key === 'Tab' && !event.shiftKey)) &&
            focusSearch(event.currentTarget)
          ) {
            event.preventDefault()
          }
        }}
      >
        {blankTerminal ? (
          <AgentDefaultContextMenu
            isDefault={blankTerminal.isDefault ?? false}
            onSetDefault={blankTerminal.onSetDefault}
          >
            <AgentTab
              label={blankTerminal.label}
              selected={pane === null}
              onClick={blankTerminal.onSelect}
            >
              <SquareTerminal className="size-4" />
            </AgentTab>
          </AgentDefaultContextMenu>
        ) : null}
        {entries.map((entry) => {
          const missing = entry.surfaces.length === 0
          const matched = matchingAgents?.includes(entry.agent) ?? false
          const disabledReason = agentDisabledReason?.(entry) ?? undefined
          return (
            <AgentDefaultContextMenu
              key={entry.agent}
              isDefault={defaultAgent === entry.agent}
              onSetDefault={
                onSetDefault && !missing && !disabledReason
                  ? () => onSetDefault(entry.agent)
                  : undefined
              }
            >
              <AgentTab
                label={entry.label}
                selected={entry.agent === pane}
                dimmed={Boolean(matchingAgents?.length) && !matched}
                matched={matched}
                disabledReason={disabledReason}
                onClick={() => onSelect(entry.agent)}
              >
                <AgentVariantIcon agent={entry.agent} size={17} />
              </AgentTab>
            </AgentDefaultContextMenu>
          )
        })}
      </div>
      {searchRef ? <div ref={searchRef} className="shrink-0" /> : null}
      <div
        ref={paneRef}
        // The setup panel's surface marker, so portaled model rows keep its flat highlight.
        data-agent-launch-setup=""
        data-passero-model-list=""
        // At least one row stays visible; past that the whole picker scrolls.
        className="flex min-h-[42px] min-w-0 shrink-0 flex-col [&_[cmdk-list]]:h-auto [&_[cmdk-list]]:max-h-none [&_[cmdk-list]]:min-h-0! [&>[cmdk-root]]:min-h-0! [&>[cmdk-root]]:overflow-y-auto [&>[cmdk-root]]:scrollbar-sleek"
        style={frozen ? { flex: '1 1 0' } : { height: `${MODEL_LIST_PX}px` }}
      />
    </div>
  )
}

function AgentTab({
  label,
  selected,
  dimmed,
  matched,
  disabledReason,
  onClick,
  children,
  ref,
  ...trigger
}: ComponentProps<'button'> & {
  label: string
  selected: boolean
  dimmed?: boolean
  matched?: boolean
  disabledReason?: string
  onClick: () => void
  children: ReactNode
}): React.JSX.Element {
  const [tipOpen, setTipOpen] = useState(false)
  const button = useRef<HTMLButtonElement | null>(null)
  const setButton = useCallback(
    (node: HTMLButtonElement | null) => {
      button.current = node
      if (typeof ref === 'function') {
        ref(node)
      } else if (ref) {
        ref.current = node
      }
    },
    [ref]
  )
  return (
    <Tooltip
      delayDuration={disabledReason ? 0 : undefined}
      open={tipOpen}
      onOpenChange={setTipOpen}
    >
      <TooltipTrigger asChild>
        <button
          {...trigger}
          ref={setButton}
          type="button"
          role="tab"
          tabIndex={selected ? 0 : -1}
          aria-selected={selected}
          aria-disabled={disabledReason ? true : undefined}
          aria-label={label}
          aria-description={disabledReason}
          data-dim={dimmed || undefined}
          data-match={matched || undefined}
          // Why: a click keeps focus, and typing, in the search field.
          onMouseDown={(event) => {
            trigger.onMouseDown?.(event)
            event.preventDefault()
          }}
          onPointerDown={(event) => {
            trigger.onPointerDown?.(event)
            // Why: clicking a locked tab keeps its reason tooltip open instead of dismissing it.
            if (disabledReason) {
              event.preventDefault()
            }
          }}
          onClick={(event) => {
            if (disabledReason) {
              event.preventDefault()
              setTipOpen(true)
            } else {
              onClick()
            }
          }}
          className={cn(
            'relative -mb-px grid h-[34px] w-9 shrink-0 place-items-center rounded-t-[7px] border-b-2 outline-none transition-[color,background-color,border-color,opacity] focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset',
            selected
              ? 'border-primary text-foreground'
              : 'border-transparent text-muted-foreground',
            disabledReason
              ? 'cursor-not-allowed opacity-35'
              : cn(
                  'cursor-pointer',
                  !selected && 'hover:bg-foreground/4 hover:text-foreground',
                  dimmed && 'opacity-25 hover:opacity-[.78]'
                )
          )}
        >
          {matched ? (
            <span className="absolute top-1 right-1 size-1 rounded-full bg-foreground/55" />
          ) : null}
          {children}
        </button>
      </TooltipTrigger>
      <TooltipContent
        side="top"
        sideOffset={6}
        onPointerDownOutside={(event) => {
          if (
            disabledReason &&
            event.target instanceof Node &&
            button.current?.contains(event.target)
          ) {
            event.preventDefault()
          }
        }}
      >
        {disabledReason ?? label}
      </TooltipContent>
    </Tooltip>
  )
}
