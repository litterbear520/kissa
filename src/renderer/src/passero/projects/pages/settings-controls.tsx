import { useState, type ReactNode } from 'react'
import { CircleAlert, Lock } from 'lucide-react'
import { Switch } from '@/components/ui/switch'
import { useTranslate } from '@/i18n/use-translate'
import type { LaunchConfig, OwnerKey, Surface } from '../model'
import { LaunchPicker } from './launch-picker'
import { saveKey, type SavedField } from '../home-feedback'
import { useHomeStore } from '../store'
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

export function LaunchRow({
  label,
  launch,
  worktreeId,
  locked,
  onLaunch,
  onSurface
}: {
  label: string
  launch: LaunchConfig
  worktreeId: string | null
  locked: boolean
  onLaunch: (launch: LaunchConfig) => void
  onSurface?: (surface: Surface) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <SettingRow label={label}>
      <LaunchPicker launch={launch} worktreeId={worktreeId} onChange={onLaunch} />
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

/** A failed write of this field, as the backend reported it. */
export function SaveError({
  owner,
  field
}: {
  owner: OwnerKey
  field: SavedField
}): React.JSX.Element | null {
  const message = useHomeStore((s) => s.saveErrors[saveKey(owner, field)])
  return message ? (
    <div data-hp="save-err" role="alert">
      <CircleAlert size={13} />
      {message}
    </div>
  ) : null
}

export function formatTokens(tokens: number, zh: boolean): string {
  return zh ? `${(tokens / 10000).toFixed(1)}万` : `${(tokens / 1000).toFixed(0)}K`
}

export function formatKb(bytes: number): string {
  return `${Math.round(bytes / 1024)} KB`
}

/** Edits stay local until the field loses focus, so each change is one write, not one per key. */
export function useCommitOnBlur<E extends HTMLInputElement | HTMLTextAreaElement>(
  value: string,
  commit: (next: string) => void
): {
  value: string
  onChange: (e: React.ChangeEvent<E>) => void
  onBlur: () => void
} {
  const [draft, setDraft] = useState<string | null>(null)
  return {
    value: draft ?? value,
    onChange: (e) => setDraft(e.target.value),
    onBlur: () => {
      if (draft !== null && draft !== value) {
        commit(draft)
      }
      setDraft(null)
    }
  }
}
