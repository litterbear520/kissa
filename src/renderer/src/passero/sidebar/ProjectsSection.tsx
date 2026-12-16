import React from 'react'
import { ChevronDown, Layers, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { SidebarSectionHeader } from '@/components/sidebar/SidebarSectionHeader'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { appStoreActions } from '@/store/actions'
import { useShallow } from '@/store/shallow'
import { ProjectGlyph } from '@/passero/projects/glyphs'
import { projectKey, type Project } from '@/passero/projects/model'
import { liveProjects, useHomeStore } from '@/passero/projects/store'
import { goHome } from '@/passero/projects/navigation'
import { openNewProjectDialog } from '@/passero/projects/dialog-requests'
import { HomeRowTail } from './HomeRowTail'
import { ProjectSidebarMenu } from './ProjectSidebarMenu'
import { ProjectWorkerTree } from './ProjectWorkerTree'
import { PASSERO_SECTION_KEYS, projectTreeFoldKey, useSidebarPrefs } from './sidebar-prefs'
import './passero-sidebar.css'

export function ProjectsSection(): React.JSX.Element {
  const t = useTranslate()
  const collapsed = useAppStoreKey('collapsedGroups', (groups) =>
    groups.has(PASSERO_SECTION_KEYS.projects)
  )
  const projects = useHomeStore(
    useShallow((s) => liveProjects(s).toSorted((a, b) => Number(b.pinned) - Number(a.pinned)))
  )
  const onList = useHomeStore((s) => s.route?.kind === 'projects')
  const title = t('passero.sidebar.projects', 'Projects')
  return (
    <section data-passero-projects-section="">
      <SidebarSectionHeader
        title={title}
        sectionId="passero-projects"
        fold={{
          collapsed,
          label: collapsed
            ? t('sidebar.projectsSection.expand', 'Expand {{title}}', { title })
            : t('sidebar.projectsSection.collapse', 'Collapse {{title}}', { title }),
          onToggle: () => appStoreActions.toggleCollapsedGroup(PASSERO_SECTION_KEYS.projects)
        }}
        actions={
          <>
            <HeaderAction
              label={t('passero.sidebar.allProjects', 'All Projects')}
              current={onList}
              onClick={() => goHome({ kind: 'projects' })}
            >
              <Layers className="size-3.5" />
            </HeaderAction>
            <HeaderAction
              label={t('passero.sidebar.newProject', 'New Project')}
              onClick={() => openNewProjectDialog()}
            >
              <Plus className="size-3.5" />
            </HeaderAction>
          </>
        }
      />
      {collapsed ? null : (
        <div className="flex flex-col gap-px px-2">
          {projects.map((project) => (
            <ProjectRow key={project.id} project={project} />
          ))}
        </div>
      )}
    </section>
  )
}

function HeaderAction({
  label,
  current = false,
  onClick,
  children
}: {
  label: string
  current?: boolean
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost-muted"
          size="icon-xs"
          className="size-[22px]"
          aria-label={label}
          aria-current={current ? 'page' : undefined}
          onClick={onClick}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent side="bottom" sideOffset={6}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}

function ProjectRow({ project }: { project: Project }): React.JSX.Element {
  const t = useTranslate()
  const current = useHomeStore((s) => s.route?.kind === 'project' && s.route.id === project.id)
  const tree = useSidebarPrefs((s) => s.projectTree)
  const treeKey = projectTreeFoldKey(project.id)
  const treeClosed = useAppStoreKey('collapsedGroups', (groups) => groups.has(treeKey))
  const [menuOpen, setMenuOpen] = React.useState(false)
  const open = (): void => goHome({ kind: 'project', id: project.id })
  return (
    <>
      <div
        role="button"
        tabIndex={0}
        data-passero-project-row=""
        data-menu-open={menuOpen || undefined}
        aria-current={current ? 'page' : undefined}
        onClick={open}
        onKeyDown={(event) => {
          if (
            event.target === event.currentTarget &&
            (event.key === 'Enter' || event.key === ' ')
          ) {
            event.preventDefault()
            open()
          }
        }}
      >
        {tree ? (
          <button
            type="button"
            data-passero-tree-fold=""
            aria-expanded={!treeClosed}
            aria-label={t('passero.sidebar.toggleWorkers', 'Show Workers')}
            onClick={(event) => {
              event.stopPropagation()
              appStoreActions.toggleCollapsedGroup(treeKey)
            }}
          >
            <ChevronDown className={treeClosed ? 'size-3 -rotate-90' : 'size-3'} />
          </button>
        ) : null}
        <ProjectGlyph glyph={project.glyph} />
        <span className="min-w-0 flex-1 truncate">{project.name}</span>
        <span data-passero-project-tail="">
          <HomeRowTail owner={projectKey(project.id)} unread={project.unread} />
        </span>
        <ProjectSidebarMenu project={project} open={menuOpen} onOpenChange={setMenuOpen} />
      </div>
      {tree && !treeClosed ? <ProjectWorkerTree project={project} /> : null}
    </>
  )
}
