import { Brain, Laptop, Layers, MessageCircle, Plus, Server } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AgentWorkingSpinner } from '@/components/agent/status/AgentWorkingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import { ProjectGlyph } from '../glyphs'
import { projectKey, type Project } from '../model'
import { countRunning, countWaiting, homeActions, itemsFor, useHomeStore } from '../store'
import { openNewProjectDialog } from '../dialog-requests'
import { goHome } from '../navigation'
import { AgentMark } from './agents'
import './pages.css'

function ProjectCard({ project }: { project: Project }): React.JSX.Element {
  const t = useTranslate()
  const running = useHomeStore((s) => countRunning(itemsFor(s, projectKey(project.id))))
  const waiting = useHomeStore((s) => countWaiting(itemsFor(s, projectKey(project.id))))
  const open = (): void =>
    project.archived
      ? homeActions.setArchived(project.id, false)
      : goHome({ kind: 'project', id: project.id })
  return (
    <button type="button" data-hp="pg-card" onClick={open}>
      <ProjectGlyph glyph={project.glyph} size="xl" />
      <span data-hp="card-tx">
        <b>{project.name}</b>
        <span>
          {project.repos.join(' · ') || t('passero.projectPages.noRepos', 'No repositories yet')}
        </span>
      </span>
      <span data-hp="tail">
        {project.archived ? (
          <Button asChild variant="outline" size="xs">
            <span>{t('passero.projectPages.restore', 'Restore')}</span>
          </Button>
        ) : (
          <>
            {running > 0 && <AgentWorkingSpinner size={11} />}
            {waiting > 0 && <span data-hp="cnt-w">{waiting}</span>}
          </>
        )}
      </span>
    </button>
  )
}

function Guide(): React.JSX.Element {
  const t = useTranslate()
  const points = [
    [
      MessageCircle,
      t('passero.projectPages.guidePoint1', 'One conversation that splits into Workers when needed')
    ],
    [
      Brain,
      t('passero.projectPages.guidePoint2', 'Every Worker reads the same instructions and memory')
    ],
    [
      Server,
      t(
        'passero.projectPages.guidePoint3',
        'Close your computer and Workers keep running on the remote host'
      )
    ],
    [
      Laptop,
      t('passero.projectPages.guidePoint4', 'Workers can also run on your computer when needed')
    ],
    [
      Layers,
      t(
        'passero.projectPages.guidePoint5',
        'Lead and Workers can use agents from different vendors'
      )
    ]
  ] as const
  return (
    <div data-hp="page" className="scrollbar-sleek">
      <div data-hp="guide">
        <div>
          <span data-hp="guide-mark">
            <Layers size={18} />
          </span>
          <h2>{t('passero.projectPages.guideTitle', 'A Project is one thing to go deep on')}</h2>
          <p>
            {t(
              'passero.projectPages.guideBody',
              'It is one conversation that stays. The Lead hands each job you give to a Worker, and tells you when it is done or needs your call.'
            )}
          </p>
          <ul>
            {points.map(([Icon, text]) => (
              <li key={text}>
                <Icon size={15} />
                {text}
              </li>
            ))}
          </ul>
          <Button variant="outline" size="sm" onClick={() => openNewProjectDialog()}>
            <Plus />
            {t('passero.projectPages.newProject', 'New Project')}
          </Button>
        </div>
        <div data-hp="gdemo" aria-hidden="true">
          <div data-user="">
            {t('passero.projectPages.demo1', 'First-token latency got slower lately, check it')}
          </div>
          <div>
            {t(
              'passero.projectPages.demo2',
              'Found it: the VAD change last week adds 200ms to every sentence.'
            )}
          </div>
          <div data-user="">
            {t('passero.projectPages.demo3', 'Change it back and add a regression test')}
          </div>
          <div>{t('passero.projectPages.demo4', 'OK, I started a Worker.')}</div>
          <div data-hp="row" data-hp-dim="">
            <AgentWorkingSpinner size={11} />
            <AgentMark agent="claude" size={13} />
            <span>{t('passero.projectPages.demo5', 'Revert the VAD change')}</span>
            <span>···</span>
          </div>
        </div>
      </div>
    </div>
  )
}

export function ProjectsPage(): React.JSX.Element {
  const t = useTranslate()
  const projects = useHomeStore((s) => s.projects)
  const archivedView = useHomeStore((s) => s.showArchived)
  const list = projects.filter((p) => p.archived === archivedView)
  if (projects.length === 0) {
    return (
      <div data-hp-root="" className="flex min-h-0 flex-1">
        <Guide />
      </div>
    )
  }
  const view = (archived: boolean): void => useHomeStore.setState({ showArchived: archived })
  return (
    <div data-hp-root="" data-hp="page" className="scrollbar-sleek">
      <div data-hp="pjl">
        <div data-hp="pjl-h">
          <h2>
            {archivedView
              ? t('passero.projectPages.archived', 'Archived')
              : t('passero.projectPages.projects', 'Projects')}
          </h2>
          <div data-hp="seg" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={!archivedView}
              onClick={() => view(false)}
            >
              {t('passero.projectPages.active', 'Active')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={archivedView}
              onClick={() => view(true)}
            >
              {t('passero.projectPages.archived', 'Archived')}
            </button>
          </div>
          <Button size="xs" onClick={() => openNewProjectDialog()}>
            <Plus />
            {t('passero.projectPages.newProject', 'New Project')}
          </Button>
        </div>
        <div data-hp="cards">
          {list.map((p) => (
            <ProjectCard key={p.id} project={p} />
          ))}
          {list.length === 0 && (
            <div data-hp="pg-empty">
              {archivedView
                ? t('passero.projectPages.noArchived', 'No archived Projects')
                : t('passero.projectPages.noActive', 'No active Projects')}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
