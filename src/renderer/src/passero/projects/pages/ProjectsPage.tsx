import { Brain, Laptop, Layers, MessageCircle, Plus, Server } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AgentWorkingSpinner } from '@/components/agent/status/AgentWorkingSpinner'
import { useTranslate } from '@/i18n/use-translate'
import { ProjectGlyph } from '../glyphs'
import { projectKey, type Project } from '../model'
import { countRunning, countWaiting, homeActions, itemsFor, useHomeStore } from '../store'
import { openNewProjectDialog } from '../dialog-requests'
import { AgentMark } from './agents'
import './pages.css'

const P = 'passero.projectPages'

function ProjectCard({ project }: { project: Project }): React.JSX.Element {
  const t = useTranslate()
  const running = useHomeStore((s) => countRunning(itemsFor(s, projectKey(project.id))))
  const waiting = useHomeStore((s) => countWaiting(itemsFor(s, projectKey(project.id))))
  const open = (): void =>
    project.archived
      ? homeActions.setArchived(project.id, false)
      : homeActions.go({ kind: 'project', id: project.id })
  return (
    <button type="button" className="hp-card" onClick={open}>
      <ProjectGlyph glyph={project.glyph} size="xl" />
      <span className="hp-card-tx">
        <b>{project.name}</b>
        <span>{project.repos.join(' · ') || t(`${P}.noRepos`, 'No repositories')}</span>
      </span>
      <span className="hp-tail">
        {project.archived ? (
          <Button asChild variant="outline" size="xs">
            <span>{t(`${P}.restore`, 'Restore')}</span>
          </Button>
        ) : (
          <>
            {running > 0 && <AgentWorkingSpinner size={11} />}
            {waiting > 0 && <span className="hp-cnt-w">{waiting}</span>}
          </>
        )}
      </span>
    </button>
  )
}

function Guide(): React.JSX.Element {
  const t = useTranslate()
  const points = [
    [MessageCircle, t(`${P}.guidePoint1`, 'One conversation that splits into Workers when needed')],
    [Brain, t(`${P}.guidePoint2`, 'Every Worker reads the same instructions and memory')],
    [Server, t(`${P}.guidePoint3`, 'Close your computer and Workers keep running on KVM')],
    [Laptop, t(`${P}.guidePoint4`, 'Workers can also work on the Mac or Windows when needed')],
    [Layers, t(`${P}.guidePoint5`, 'Lead and Workers can use agents from different vendors')]
  ] as const
  return (
    <div className="hp-page scrollbar-sleek">
      <div className="hp-guide">
        <div>
          <span className="hp-guide-mark">
            <Layers size={18} />
          </span>
          <h2>{t(`${P}.guideTitle`, 'A Project is one thing to go deep on')}</h2>
          <p>
            {t(
              `${P}.guideBody`,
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
            {t(`${P}.newProject`, 'New Project')}
          </Button>
        </div>
        <div className="hp-gdemo" aria-hidden="true">
          <div data-user="">
            {t(`${P}.demo1`, 'First-token latency got slower lately, check it')}
          </div>
          <div>
            {t(`${P}.demo2`, 'Found it: the VAD change last week adds 200ms to every sentence.')}
          </div>
          <div data-user="">{t(`${P}.demo3`, 'Change it back and add a regression test')}</div>
          <div>{t(`${P}.demo4`, 'OK, I started a Worker.')}</div>
          <div className="hp-row" data-hp-dim="">
            <AgentWorkingSpinner size={11} />
            <AgentMark agent="claude" size={13} />
            <span>{t(`${P}.demo5`, 'Revert the VAD change')}</span>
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
  if (list.length === 0 && !archivedView) {
    return (
      <div className="hp flex min-h-0 flex-1">
        <Guide />
      </div>
    )
  }
  const view = (archived: boolean): void => useHomeStore.setState({ showArchived: archived })
  return (
    <div className="hp hp-page scrollbar-sleek">
      <div className="hp-pjl">
        <div className="hp-pjl-h">
          <h2>{archivedView ? t(`${P}.archived`, 'Archived') : 'Projects'}</h2>
          <div className="hp-seg">
            <button type="button" aria-pressed={!archivedView} onClick={() => view(false)}>
              {t(`${P}.active`, 'Active')}
            </button>
            <button type="button" aria-pressed={archivedView} onClick={() => view(true)}>
              {t(`${P}.archived`, 'Archived')}
            </button>
          </div>
          <Button size="xs" onClick={() => openNewProjectDialog()}>
            <Plus />
            {t(`${P}.newProject`, 'New Project')}
          </Button>
        </div>
        <div className="hp-cards">
          {list.map((p) => (
            <ProjectCard key={p.id} project={p} />
          ))}
          {list.length === 0 && (
            <div className="hp-empty">{t(`${P}.noArchived`, 'No archived Projects')}</div>
          )}
        </div>
      </div>
    </div>
  )
}
