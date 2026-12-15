import markSvg from '../../../../../passero/icons/passero.svg?raw'
import { cn } from '@/lib/class-names'

const MARK_PATH = /\sd="([^"]+)"/.exec(markSvg)?.[1] ?? ''

export function PasseroMark({
  className,
  label
}: {
  className?: string
  label?: string
}): React.JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      fillRule="evenodd"
      className={cn('shrink-0', className)}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <path d={MARK_PATH} />
    </svg>
  )
}
