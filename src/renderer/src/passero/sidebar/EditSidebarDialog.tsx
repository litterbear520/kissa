import React from 'react'
import { Layers, Lock, Search, SquarePen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { appStoreActions } from '@/store/actions'
import { RouterGlyph } from '@/passero/projects/glyphs'
import { NAV_ENTRIES } from './nav-entries'
import { setProjectTree, useSidebarPrefs } from './sidebar-prefs'

const ICON_CLASS = 'size-4 shrink-0 text-muted-foreground'

/** Which page entries are their own sidebar rows, and whether Projects list their Workers. */
export function EditSidebarDialog({ onClose }: { onClose: () => void }): React.JSX.Element {
  const t = useTranslate()
  const settings = useAppStoreKey('settings')
  const projectTree = useSidebarPrefs((s) => s.projectTree)
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent size="compact" data-passero-edit-sidebar="">
        <DialogHeader>
          <DialogTitle size="compact">
            {t('passero.sidebar.editSidebarTitle', 'Edit sidebar')}
          </DialogTitle>
        </DialogHeader>
        <div className="flex flex-col">
          <FixedRow
            icon={<RouterGlyph size={16} />}
            label={t('passero.sidebar.router', 'Router')}
          />
          <FixedRow
            icon={<SquarePen className={ICON_CLASS} strokeWidth={1.75} />}
            label={t('passero.sidebar.newSession', 'New session')}
          />
          <FixedRow
            icon={<Search className={ICON_CLASS} strokeWidth={1.75} />}
            label={t('auto.components.sidebar.SidebarNav.80611a8b10', 'Search')}
          />
          {NAV_ENTRIES.map((entry) => {
            const row = entry.isRow(settings)
            return (
              <ChoiceRow
                key={entry.id}
                checked={row}
                onChange={() => void appStoreActions.updateSettings({ [entry.setting]: !row })}
                icon={<entry.icon className={ICON_CLASS} strokeWidth={1.75} />}
                label={entry.label(t)}
              />
            )
          })}
          <div className="my-1.5 h-px bg-border" />
          <ChoiceRow
            checked={projectTree}
            onChange={() => setProjectTree(!projectTree)}
            icon={<Layers className={ICON_CLASS} strokeWidth={1.75} />}
            label={t('passero.sidebar.projectTree', 'List Workers under each Project')}
          />
        </div>
        <DialogFooter>
          <Button type="button" size="sm" onClick={onClose}>
            {t('passero.sidebar.done', 'Done')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function FixedRow({ icon, label }: { icon: React.ReactNode; label: string }): React.JSX.Element {
  return (
    <div data-passero-edit-row="" data-fixed="">
      <Checkbox checked disabled />
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <Lock className="size-3.5 shrink-0 text-muted-foreground" />
    </div>
  )
}

function ChoiceRow({
  checked,
  onChange,
  icon,
  label
}: {
  checked: boolean
  onChange: () => void
  icon: React.ReactNode
  label: string
}): React.JSX.Element {
  return (
    <label data-passero-edit-row="">
      <Checkbox checked={checked} onCheckedChange={onChange} />
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </label>
  )
}
