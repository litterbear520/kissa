import { BookOpen, CalendarClock, Files, List, Smartphone, type LucideIcon } from 'lucide-react'
import type { GlobalSettings } from '../../../../shared/settings/global-settings-types'
import {
  shouldShowArtifactsButton,
  shouldShowAutomationsButton,
  shouldShowMobileButton,
  shouldShowSkillsButton
} from '@/components/sidebar/chrome/SidebarNav'
import { appStoreActions } from '@/store/actions'
import type { Translate } from '@/i18n/use-translate'

type RowSetting =
  | 'showTasksButton'
  | 'showAutomationsButton'
  | 'showMobileButton'
  | 'showArtifactsButton'
  | 'showSkillsButton'

type Settings = Partial<Pick<GlobalSettings, RowSetting>> | null | undefined

/** A page entry that is either its own sidebar row or an item in More. The upstream "show … button"
 *  setting decides which, so the View menu, a row's Hide and Edit sidebar… all flip the same switch. */
export type NavEntry = {
  id: string
  icon: LucideIcon
  label: (t: Translate) => string
  setting: RowSetting
  isRow: (settings: Settings) => boolean
  open: () => void
  tourTarget?: string
}

export const NAV_ENTRIES: readonly NavEntry[] = [
  {
    id: 'tasks',
    icon: List,
    label: (t) => t('auto.components.sidebar.SidebarNav.fee535205b', 'Tasks'),
    setting: 'showTasksButton',
    isRow: (settings) => settings?.showTasksButton !== false,
    open: () => appStoreActions.openTaskPage(),
    tourTarget: 'sidebar-tasks'
  },
  {
    id: 'automations',
    icon: CalendarClock,
    label: (t) => t('auto.components.sidebar.SidebarNav.f323383e9a', 'Automations'),
    setting: 'showAutomationsButton',
    isRow: (settings) => shouldShowAutomationsButton(settings),
    open: () => appStoreActions.openAutomationsPage()
  },
  {
    id: 'mobile',
    icon: Smartphone,
    label: (t) => t('auto.components.sidebar.SidebarNav.1b5c41caee', 'Orca Mobile'),
    setting: 'showMobileButton',
    isRow: (settings) => shouldShowMobileButton(settings),
    open: () => appStoreActions.openMobilePage()
  },
  {
    id: 'artifacts',
    icon: Files,
    label: (t) => t('auto.components.sidebar.SidebarNav.artifacts', 'Artifacts'),
    setting: 'showArtifactsButton',
    isRow: (settings) => shouldShowArtifactsButton(settings),
    open: () => appStoreActions.openArtifactsPage()
  },
  {
    id: 'skills',
    icon: BookOpen,
    label: (t) => t('auto.components.sidebar.SidebarNav.skills', 'Skills'),
    setting: 'showSkillsButton',
    isRow: (settings) => shouldShowSkillsButton(settings),
    open: () => appStoreActions.openSkillsPage()
  }
]

const MOVED_TO_MORE_KEY = 'passero.sidebar.entriesMovedToMore'

/** Tasks, Automations and Orca Mobile start in More. Runs once per install; Edit sidebar… brings them back. */
export function moveEntriesToMoreOnce(): void {
  try {
    if (localStorage.getItem(MOVED_TO_MORE_KEY) === '1') {
      return
    }
    localStorage.setItem(MOVED_TO_MORE_KEY, '1')
  } catch {
    return
  }
  void appStoreActions.updateSettings({
    showTasksButton: false,
    showAutomationsButton: false,
    showMobileButton: false
  })
}
