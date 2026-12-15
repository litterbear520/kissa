import React, { Suspense, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { toggleDetailsSection, useDetailsStore, type DetailsSection } from './details-state'

const ROW_CLASS_NAME =
  'group/details-row flex min-h-[30px] min-w-0 items-center gap-2.5 rounded-md px-1 text-[13px] text-foreground'

/** An icon and a value, with no name column. */
export function DetailsRow({
  icon,
  title,
  onClick,
  expanded,
  alignTop,
  children
}: {
  icon: React.ReactNode
  title?: string
  onClick?: () => void
  expanded?: boolean
  /** For a value that wraps: the icon stays beside its first line. */
  alignTop?: boolean
  children: React.ReactNode
}): React.JSX.Element {
  const content = (
    <>
      <span
        className={cn('flex shrink-0 text-muted-foreground', alignTop && 'self-start pt-[7px]')}
      >
        {icon}
      </span>
      {children}
    </>
  )
  if (!onClick) {
    return (
      <div className={ROW_CLASS_NAME} title={title}>
        {content}
      </div>
    )
  }
  return (
    <div
      role="button"
      tabIndex={0}
      aria-expanded={expanded}
      title={title}
      className={cn(ROW_CLASS_NAME, 'cursor-pointer hover:bg-accent')}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault()
          onClick()
        }
      }}
    >
      {content}
    </div>
  )
}

/** A row's icon action; `reveal` keeps it out of sight until the row is hovered or focused. */
export const DetailsRowIconButton = React.forwardRef<
  HTMLButtonElement,
  React.ComponentProps<'button'> & { label: string; reveal?: boolean }
>(function DetailsRowIconButton({ label, reveal, className, children, ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      className={cn(
        'flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:opacity-100 data-[state=open]:opacity-100',
        reveal && 'opacity-0 group-hover/details-row:opacity-100',
        className
      )}
      {...props}
    >
      {children}
    </button>
  )
})

/** The `/mcp` tray sits above the composer with its own gutter; in Details it uses the panel's width. */
export function DetailsTrayFrame({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="[&>[data-native-chat-composer-tab-strip]]:bg-transparent [&>[data-native-chat-composer-tab-strip]]:px-0 [&>[data-native-chat-composer-tab-strip]]:pt-0">
      {children}
    </div>
  )
}

/** Passero's own lists show three rows, then Show more / Show less. */
export function ShowMoreList({ rows }: { rows: React.ReactNode[] }): React.JSX.Element | null {
  const t = useTranslate()
  const [all, setAll] = useState(false)
  if (rows.length === 0) {
    return null
  }
  return (
    <>
      {all ? rows : rows.slice(0, 3)}
      {rows.length > 3 ? (
        <button
          type="button"
          className="mt-0.5 rounded-md px-1 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
          onClick={() => setAll((value) => !value)}
        >
          {all
            ? t('passero.details.showLess', 'Show less')
            : t('passero.details.showMore', 'Show more')}
        </button>
      ) : null}
    </>
  )
}

/** One row ("Name ›" and a short value) that expands in place; expanded state persists. */
export function DetailsSectionRow({
  section,
  title,
  summary,
  children
}: {
  section: DetailsSection
  title: string
  summary?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  const expanded = useDetailsStore((s) => s.expanded[section])
  return (
    <section className="border-b border-border" data-details-section={section}>
      <button
        type="button"
        aria-expanded={expanded}
        className="flex h-[42px] w-full items-center gap-1.5 px-1 text-left text-[13px] text-foreground hover:bg-accent"
        onClick={() => toggleDetailsSection(section)}
      >
        <span>{title}</span>
        <ChevronRight
          size={13}
          className={cn(
            'shrink-0 text-muted-foreground transition-transform',
            expanded && 'rotate-90'
          )}
        />
        <span className="flex-1" />
        {expanded ? null : summary}
      </button>
      {expanded ? (
        <div className="flex flex-col pt-0.5 pb-2.5">
          <Suspense fallback={null}>{children}</Suspense>
        </div>
      ) : null}
    </section>
  )
}
