import { create } from 'zustand'
import type { OwnerKey } from '../model'

// The settings dialog's switches; each reads its default until the user flips it.
export type SettingSwitch =
  | 'resumeAfterLimit'
  | 'notify'
  | 'notifyDecide'
  | 'notifyReview'
  | 'notifyLead'
  | 'notifyWorker'
  | 'notifyChannels'
  | 'tidyMemory'
  | 'explainOptions'

const SWITCH_DEFAULTS: Record<SettingSwitch, (owner: OwnerKey) => boolean> = {
  resumeAfterLimit: () => true,
  notify: () => true,
  notifyDecide: () => true,
  notifyReview: () => true,
  notifyLead: () => true,
  notifyWorker: () => false,
  notifyChannels: (owner) => owner === 'router',
  tidyMemory: () => true,
  explainOptions: () => true
}

// Who used tokens this week: 'lead' is the Router or the Project's Lead, anything else a Worker id.
export type UsageRow = { who: string; agent: string; tokens: number }

export type SettingsHost = { id: string; name: string; online: boolean; laptop: boolean }

export type RouterFacts = {
  runsOn: string
  role: string
  instructionsFile: string
  instructions: string
  memoryFiles: number
  memoryBytes: number
  lastTidy: { at: number; savedBytes: number } | null
}

type SettingsState = {
  switches: Partial<Record<`${OwnerKey}:${SettingSwitch}`, boolean>>
  usage: Partial<Record<OwnerKey, UsageRow[]>>
  hosts: SettingsHost[]
  router: RouterFacts | null
  memoryUpdatedAt: Partial<Record<OwnerKey, number>>
}

export const useSettingsStore = create<SettingsState>()(() => ({
  switches: {},
  usage: {},
  hosts: [],
  router: null,
  memoryUpdatedAt: {}
}))

export function switchOn(
  state: Pick<SettingsState, 'switches'>,
  owner: OwnerKey,
  key: SettingSwitch
): boolean {
  return state.switches[`${owner}:${key}`] ?? SWITCH_DEFAULTS[key](owner)
}

export function setSwitch(owner: OwnerKey, key: SettingSwitch, on: boolean): void {
  useSettingsStore.setState((s) => ({ switches: { ...s.switches, [`${owner}:${key}`]: on } }))
}
