import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { closeHomeDialog } from '../dialog-requests'
import './pages.css'

export function CloseButton(): React.JSX.Element {
  const t = useTranslate()
  return (
    <Button
      type="button"
      variant="ghost-muted"
      size="icon-toolbar"
      className="ml-auto"
      aria-label={t('passero.projectPages.close', 'Close')}
      onClick={closeHomeDialog}
    >
      <X size={15} />
    </Button>
  )
}

/** The dialog frame both home dialogs share: a flush card the width the prototype gives it. */
export function HomeDialogShell({
  title,
  wide,
  children
}: {
  title: string
  wide: boolean
  children: ReactNode
}): React.JSX.Element {
  return (
    <Dialog open onOpenChange={(open) => !open && closeHomeDialog()}>
      <DialogContent
        size="flush"
        showCloseButton={false}
        aria-describedby={undefined}
        data-hp-dialog={wide ? 'wide' : 'narrow'}
        className={wide ? 'sm:max-w-[860px]' : 'sm:max-w-[520px]'}
      >
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <div data-hp-root="">{children}</div>
      </DialogContent>
    </Dialog>
  )
}
