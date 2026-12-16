import { useHomeStore } from '../store'
import { HomeSettingsDialog } from './HomeSettingsDialog'
import { NewProjectDialog } from './NewProjectDialog'

/** Mount once: shows whichever home dialog dialog-requests.ts opened. */
export function HomeDialogs(): React.JSX.Element | null {
  const dialog = useHomeStore((s) => s.dialog)
  if (!dialog) {
    return null
  }
  return dialog.kind === 'new-project' ? (
    <NewProjectDialog prefill={dialog.prefill} />
  ) : (
    <HomeSettingsDialog section={dialog.section} projectId={dialog.projectId} />
  )
}
