import { defineFixture } from '@/component-fixtures/component-fixture'
import { openHomeSettings } from '../dialog-requests'
import type { SettingsSection } from '../store'
import { HomeDialogs } from './HomeDialogs'
import { feedbackActions } from '../home-feedback'
import { PROTOTYPE_REPOS, seedPrototype, showInChinese } from '../fixtures/fixture-seed'

function settings(section: SettingsSection, projectId: string | null, setup?: () => void) {
  return defineFixture({
    width: 1280,
    store: { repos: PROTOTYPE_REPOS },
    setup: () => {
      seedPrototype()
      openHomeSettings(section, projectId)
      setup?.()
    },
    interact: showInChinese,
    render: () => <HomeDialogs />
  })
}

export const projectGeneral = settings('general', 'p1')
export const projectNotifications = settings('notifications', 'p1')
export const projectMemory = settings('memory', 'p1')
export const projectEnvironment = settings('environment', 'p1')
export const projectUsage = settings('usage', 'p1')
export const projectAdvanced = settings('advanced', 'p1')
export const routerGeneral = settings('general', null)
export const routerNotifications = settings('notifications', null)
export const routerMemory = settings('memory', null)
export const routerEnvironment = settings('environment', null)
export const routerUsage = settings('usage', null)
export const routerAdvanced = settings('advanced', null)
export const projectGeneralSaveFailed = settings('general', 'p1', () =>
  feedbackActions.setSaveError(
    'project:p1',
    'instructions',
    'EACCES: permission denied, open projects/cst-ros/AGENTS.md'
  )
)
