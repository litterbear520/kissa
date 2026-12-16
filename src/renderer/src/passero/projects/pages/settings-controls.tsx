import type { ReactNode } from 'react'
import { ChevronDown, Lock } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { useTranslate } from '@/i18n/use-translate'
import type { LaunchConfig, OwnerKey, Surface } from '../model'
import { AgentMark, agentName, effortName } from './agents'
import { setSwitch, switchOn, useSettingsStore, type SettingSwitch } from './settings-state'
import { SurfaceToggle } from './NewProjectDialog'

export function SettingRow({
  label,
  danger = false,
  children
}: {
  label: string
  danger?: boolean
  children?: ReactNode
}): React.JSX.Element {
  return (
    <div data-hp="srow">
      <div data-hp="lb" data-danger={danger ? '' : undefined}>
        {label}
      </div>
      {children}
    </div>
  )
}

export function SettingBlock({
  label,
  aside,
  children
}: {
  label: string
  aside?: ReactNode
  children: ReactNode
}): React.JSX.Element {
  return (
    <div data-hp="sblock">
      <div data-hp="sblock-h">
        {label}
        {aside}
      </div>
      {children}
    </div>
  )
}

export function SettingSwitchControl({
  owner,
  name,
  label
}: {
  owner: OwnerKey
  name: SettingSwitch
  label: string
}): React.JSX.Element {
  const on = useSettingsStore((s) => switchOn(s, owner, name))
  return (
    <Switch
      data-hp-switch=""
      aria-label={label}
      checked={on}
      onCheckedChange={(checked) => setSwitch(owner, name, checked)}
    />
  )
}

export function SwitchRow({
  owner,
  name,
  label
}: {
  owner: OwnerKey
  name: SettingSwitch
  label: string
}): React.JSX.Element {
  return (
    <SettingRow label={label}>
      <SettingSwitchControl owner={owner} name={name} label={label} />
    </SettingRow>
  )
}

/** Agent · model · effort, the way the launch picker's pill shows a choice; Chat/Terminal beside it. */
export function LaunchRow({
  label,
  launch,
  locked,
  onSurface
}: {
  label: string
  launch: LaunchConfig
  locked: boolean
  onSurface?: (surface: Surface) => void
}): React.JSX.Element {
  const t = useTranslate()
  const name = [agentName(launch.agent), launch.model].filter(Boolean).join(' · ')
  return (
    <SettingRow label={label}>
      <button type="button" data-hp="mpick">
        <AgentMark agent={launch.agent} size={14} />
        {name}
        {launch.effort && <span data-hp="lv">{effortName(launch.effort)}</span>}
        <ChevronDown size={12} />
      </button>
      <SurfaceToggle value={launch.surface} onChange={onSurface} locked={locked} iconSize={12} />
      {locked && (
        <Lock
          size={13}
          data-hp="faint"
          aria-label={t('passero.projectPages.surfaceLocked', "Can't change after creation")}
        />
      )}
    </SettingRow>
  )
}

export function formatTokens(tokens: number, zh: boolean): string {
  return zh ? `${(tokens / 10000).toFixed(1)}万` : `${(tokens / 1000).toFixed(0)}K`
}

export function formatKb(bytes: number): string {
  return `${Math.round(bytes / 1024)} KB`
}
