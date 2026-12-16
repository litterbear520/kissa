import { Bell, Brain, ChartNoAxesColumn, Cloud, Settings, Wrench } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { projectKey } from '../model'
import { useHomeStore, type SettingsSection } from '../store'
import { openHomeSettings } from '../dialog-requests'
import { CloseButton, HomeDialogShell } from './dialog-shell'
import { ProjectGeneral, RouterGeneral } from './settings-general'
import { NotificationsSection, ProjectMemory, RouterMemory } from './settings-sections'
import {
  AdvancedSection,
  ProjectEnvironment,
  RouterEnvironment,
  UsageSection
} from './settings-env-usage'

const SECTIONS = [
  ['general', Settings],
  ['notifications', Bell],
  ['memory', Brain],
  ['environment', Cloud],
  ['usage', ChartNoAxesColumn],
  ['advanced', Wrench]
] as const

function useSectionNames(): Record<SettingsSection, string> {
  const t = useTranslate()
  return {
    general: t('passero.projectPages.general', 'General'),
    notifications: t('passero.projectPages.notifications', 'Notifications'),
    memory: t('passero.projectPages.memory', 'Memory'),
    environment: t('passero.projectPages.environment', 'Environment'),
    usage: t('passero.projectPages.usage', 'Usage'),
    advanced: t('passero.projectPages.advanced', 'Advanced')
  }
}

function SectionBody({
  section,
  projectId
}: {
  section: SettingsSection
  projectId: string | null
}): React.JSX.Element | null {
  const router = useHomeStore((s) => s.router)
  const project = useHomeStore((s) => s.projects.find((p) => p.id === projectId) ?? null)
  const owner = project ? projectKey(project.id) : 'router'
  if (section === 'notifications') {
    return <NotificationsSection owner={owner} router={router} />
  }
  if (section === 'usage') {
    return <UsageSection owner={owner} />
  }
  if (section === 'advanced') {
    return <AdvancedSection owner={owner} />
  }
  if (project) {
    return section === 'general' ? (
      <ProjectGeneral project={project} />
    ) : section === 'memory' ? (
      <ProjectMemory project={project} />
    ) : (
      <ProjectEnvironment project={project} />
    )
  }
  if (!router) {
    return null
  }
  return section === 'general' ? (
    <RouterGeneral router={router} />
  ) : section === 'memory' ? (
    <RouterMemory router={router} />
  ) : (
    <RouterEnvironment />
  )
}

export function HomeSettingsDialog({
  section,
  projectId
}: {
  section: SettingsSection
  projectId: string | null
}): React.JSX.Element {
  const t = useTranslate()
  const names = useSectionNames()
  const projectName = useHomeStore((s) => s.projects.find((p) => p.id === projectId)?.name ?? null)
  const title =
    projectId === null
      ? t('passero.projectPages.routerSettings', 'Router settings')
      : t('passero.projectPages.projectSettings', '{{name}} · Settings', {
          name: projectName ?? ''
        })
  return (
    <HomeDialogShell title={title} wide>
      <div data-hp="set">
        <div data-hp="set-h">
          {title}
          <CloseButton />
        </div>
        <div data-hp="set-b">
          <nav data-hp="set-nav">
            {SECTIONS.map(([id, Icon]) => (
              <button
                key={id}
                type="button"
                data-hp="nav-row"
                aria-current={id === section}
                onClick={() => openHomeSettings(id, projectId)}
              >
                <Icon size={15} />
                {names[id]}
              </button>
            ))}
          </nav>
          <div data-hp="set-main" className="scrollbar-sleek">
            <SectionBody section={section} projectId={projectId} />
          </div>
        </div>
      </div>
    </HomeDialogShell>
  )
}
