import type React from 'react'
import { ExternalLink, Laptop, Server } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { ItemStatusIcon } from '../glyphs'
import type { WorkItem } from '../model'
import { ItemMenu } from './ItemMenu'
import './panel.css'

const HOSTS: Record<string, { name: string; Icon: typeof Server }> = {
  kvm: { name: 'KVM', Icon: Server },
  mac: { name: 'Mac', Icon: Laptop },
  win: { name: 'Windows', Icon: Laptop }
}

/** The bar on top of an open Worker tab: status, title, where it runs, open in its workspace, ⋯. */
export function WorkerHeader({
  item,
  onOpenExternally
}: {
  item: WorkItem
  onOpenExternally?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const routerAsk = item.kind === 'router-ask'
  const host = HOSTS[item.host] ?? { name: item.host, Icon: Server }
  return (
    <div data-hp="wh">
      <ItemStatusIcon status={item.status} />
      <span data-hp="nm">{item.title}</span>
      {routerAsk ? null : (
        <>
          <span data-hp="host">
            <host.Icon size={12} />
            {host.name}
          </span>
          <button
            type="button"
            data-hp="ibtn lg"
            aria-label={t('passero.homePanel.openInWorkspace', 'Open in workspace')}
            onClick={onOpenExternally}
          >
            <ExternalLink size={15} />
          </button>
        </>
      )}
      <ItemMenu item={item} hp="ibtn lg" iconSize={15} />
    </div>
  )
}
