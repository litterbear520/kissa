import { create } from 'zustand'
import type { OwnerKey } from '../model'

export type UsageRow = { who: string; agent: string; tokens: number }

export type WorkPlace = { id: string; name: string; online: boolean; laptop: boolean }

export type RouterFacts = {
  runsOn: string
  role: string
  instructionsFile: string
  instructions: string
  memoryFiles: number
  memoryBytes: number
}

type SettingsState = {
  usage: Partial<Record<OwnerKey, UsageRow[]>>
  places: WorkPlace[]
  router: RouterFacts | null
  memoryUpdatedAt: Partial<Record<OwnerKey, number>>
}

export const useSettingsStore = create<SettingsState>()(() => ({
  usage: {},
  places: [],
  router: null,
  memoryUpdatedAt: {}
}))
