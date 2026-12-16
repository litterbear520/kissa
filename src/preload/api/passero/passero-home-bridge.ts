import { ipcRenderer } from 'electron'
import type { PasseroSkillsLink } from '../../../shared/passero/home-host'

export type PasseroHomeApi = {
  agentVersion: (agent: string) => Promise<string | null>
  filesAbove: (dir: string, name: string) => Promise<string[]>
  linkSharedSkills: (home: string) => Promise<PasseroSkillsLink>
}

export const passeroHomeApi = {
  agentVersion: (agent) => ipcRenderer.invoke('passero:agentVersion', agent),
  filesAbove: (dir, name) => ipcRenderer.invoke('passero:filesAbove', dir, name),
  linkSharedSkills: (home) => ipcRenderer.invoke('passero:linkSharedSkills', home)
} satisfies PasseroHomeApi
