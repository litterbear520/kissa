import type React from 'react'
import { ChartNoAxesColumn, Clock, Eye, Moon, RefreshCw } from 'lucide-react'

const ICONS: Record<string, typeof Clock> = {
  moon: Moon,
  eye: Eye,
  chart: ChartNoAxesColumn,
  clock: Clock,
  refresh: RefreshCw
}

export function AutomationIcon({ icon }: { icon: string }): React.JSX.Element {
  const Icon = ICONS[icon] ?? Clock
  return <Icon size={14} />
}
