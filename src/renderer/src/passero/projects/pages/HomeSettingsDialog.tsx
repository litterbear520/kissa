import { Bell, Brain, ChartNoAxesColumn, Cloud, Settings, Wrench } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { projectKey } from '../model'
import { useHomeStore, type SettingsSection } from '../store'
import { openHomeSettings } from '../dialog-requests'
import { CloseButton, HomeDialogShell } from './dialog-shell'
import { P } from './settings-controls'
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
    general: t(`${P}.general`, 'General'),
    notifications: t(`${P}.notifications`, 'Notifications'),
    memory: t(`${P}.memory`, 'Memory'),
    environment: t(`${P}.environment`, 'Environment'),
    usage: t(`${P}.usage`, 'Usage'),
    advanced: t(`${P}.advanced`, 'Advanced')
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
  const projectName = useHomeStore(
    (s) => s.projects.find((p) => p.id === projectId)?.name ?? null
  )
  const title =
    projectId === null
      ? t(`${P}.routerSettings`, 'Router settings')
      : t(`${P}.projectSettings`, '{{name}} · Settings', { name: projectName ?? '' })
  return (
    <HomeDialogShell title={title} wide>
      <div className="hp-set">
        <div className="hp-set-h">
          {title}
          <CloseButton />
        </div>
        <div className="hp-set-b">
          <nav className="hp-set-nav">
            {SECTIONS.map(([id, Icon]) => (
              <button
                key={id}
                type="button"
                className="hp-nav-row"
                aria-current={id === section}
                onClick={() => openHomeSettings(id, projectId)}
              >
                <Icon size={15} />
                {names[id]}
              </button>
            ))}
          </nav>
          <div className="hp-set-main scrollbar-sleek">
            <SectionBody section={section} projectId={projectId} />
          </div>
        </div>
      </div>
    </HomeDialogShell>
  )
}
