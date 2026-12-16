import { useHomeStore, type NewProjectPrefill, type SettingsSection } from './store'

export function openNewProjectDialog(prefill?: NewProjectPrefill): void {
  useHomeStore.setState({ dialog: { kind: 'new-project', prefill: prefill ?? null } })
}

export function openHomeSettings(section: SettingsSection, projectId: string | null): void {
  useHomeStore.setState({ dialog: { kind: 'settings', section, projectId } })
}

export function closeHomeDialog(): void {
  useHomeStore.setState({ dialog: null })
}
