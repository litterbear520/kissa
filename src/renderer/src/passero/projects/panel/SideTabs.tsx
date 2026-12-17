import type React from 'react'
import {
  Brain,
  ChartNoAxesColumn,
  Check,
  Clock,
  File,
  Plug,
  Star,
  Upload,
  Users
} from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { useNow } from '@/lib/window-activity/use-now'
import { projectIdOf, type OwnerKey, type Project, type ProjectFile, type WorkItem } from '../model'
import { countRunning, countWaiting, useHomeStore } from '../store'
import { showPageTab } from '../navigation'
import { openHomeSettings } from '../dialog-requests'
import { openHomePath, uploadProjectFiles } from '../backend/home-actions'
import { SourceMark, useAgo, useOwnerLabel, usePageItems } from './panel-parts'

function useProject(owner: OwnerKey): Project | undefined {
  const id = projectIdOf(owner)
  return useHomeStore((s) => (id ? s.projects.find((p) => p.id === id) : undefined))
}

/** The page's own conversation; chats from the Router's channels and timed runs are not listed yet. */
export function ChatsTab({ owner }: { owner: OwnerKey }): React.JSX.Element {
  const t = useTranslate()
  const ago = useAgo()
  const now = useNow(60_000)
  const workers = useHomeStore(
    (s) => s.workers[owner]?.filter((id) => s.items[id]?.kind === 'worker').length ?? 0
  )
  const convShown = useHomeStore((s) => (s.activeTab[owner] ?? 'conv') === 'conv')
  const open = (): void => showPageTab(owner, 'conv')
  return (
    <div className="scrollbar-sleek" data-hp="body">
      <div
        data-hp="it"
        role="button"
        tabIndex={0}
        aria-current={convShown ? 'page' : undefined}
        onClick={open}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            open()
          }
        }}
      >
        <span data-hp="lead">
          <SourceMark source="home" size={14} />
        </span>
        <div data-hp="tx">
          <div data-hp="t">
            <span data-hp="nm">{t('passero.homePanel.mainChat', 'Main chat')}</span>
          </div>
          {workers ? (
            <div data-hp="l2">
              {t('passero.homePanel.workerCount', '{{count}} Workers', { count: workers })}
            </div>
          ) : null}
        </div>
        <span data-hp="tm">{ago(now)}</span>
      </div>
    </div>
  )
}

export function ConnectorsTab({ owner }: { owner: OwnerKey }): React.JSX.Element {
  const t = useTranslate()
  const router = useHomeStore((s) => s.router)
  const project = useProject(owner)
  if (project) {
    return (
      <div className="scrollbar-sleek" data-hp="body">
        <div data-hp="sec">{t('passero.homePanel.mcpServers', 'MCP servers')}</div>
        {(project.mcpServers ?? []).map((name) => (
          <div key={name} data-hp="cn">
            <span data-hp="cn-ic">
              <Plug size={15} />
            </span>
            <div data-hp="nm">
              <b>{name}</b>
            </div>
            <span data-hp="okdot" />
          </div>
        ))}
      </div>
    )
  }
  const connectors = router?.connectors ?? []
  return (
    <div className="scrollbar-sleek" data-hp="body">
      <div data-hp="sec">{t('passero.homePanel.connected', 'Connected')}</div>
      {connectors
        .filter((c) => c.connected)
        .map((c) => (
          <div key={c.source} data-hp="cn">
            <span data-hp="cn-ic">
              <SourceMark source={c.source} size={18} />
            </span>
            <div data-hp="nm">
              <b>{c.name}</b>
              {c.detail ? <span>{c.detail}</span> : null}
            </div>
            <span data-hp="okdot" />
          </div>
        ))}
    </div>
  )
}

function ContextCard({
  icon: Icon,
  title,
  value,
  onOpen
}: {
  icon: typeof File
  title: string
  value: string
  onOpen: () => void
}): React.JSX.Element {
  return (
    <button type="button" data-hp="ctx" onClick={onOpen}>
      <b>
        <Icon size={14} />
        {title}
      </b>
      <div data-hp="v">{value}</div>
    </button>
  )
}

function FileRow({ file, at }: { file: ProjectFile; at: string[] }): React.JSX.Element {
  const ago = useAgo()
  const open = (): void => openHomePath(...at, file.name)
  return (
    <div
      data-hp="f"
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          open()
        }
      }}
    >
      <File size={14} />
      <span>{file.name}</span>
      {file.updatedAt ? <span data-hp="tm">{ago(file.updatedAt)}</span> : null}
    </div>
  )
}

export function FilesTab({ owner }: { owner: OwnerKey }): React.JSX.Element {
  const t = useTranslate()
  const router = useHomeStore((s) => s.router)
  const project = useProject(owner)
  const filesHeading = <div data-hp="sec">{t('passero.homePanel.files', 'Files')}</div>
  if (project) {
    return (
      <div className="scrollbar-sleek" data-hp="body">
        <ContextCard
          icon={File}
          title={t('passero.homePanel.instructionsFile', 'Instructions · {{file}}', {
            file: 'AGENTS.md'
          })}
          value={project.instructions.split('\n')[0]}
          onOpen={() => openHomeSettings('general', project.id)}
        />
        <ContextCard
          icon={Star}
          title={t('passero.homePanel.goal', 'Goal')}
          value={project.goal}
          onOpen={() => openHomeSettings('memory', project.id)}
        />
        <ContextCard
          icon={Brain}
          title={t('passero.homePanel.memoryFile', 'Memory · {{file}}', { file: 'MEMORY.md' })}
          value={project.memory.join(' · ')}
          onOpen={() => openHomeSettings('memory', project.id)}
        />
        {filesHeading}
        {project.files.map((f) => (
          <FileRow key={f.name} file={f} at={['projects', project.id, 'files']} />
        ))}
        <div data-hp="drop">
          <Upload size={18} />
          <button type="button" data-hp="btn" onClick={() => uploadProjectFiles(project.id)}>
            {t('passero.homePanel.upload', 'Upload files')}
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className="scrollbar-sleek" data-hp="body">
      <ContextCard
        icon={File}
        title={t('passero.homePanel.instructions', 'Instructions')}
        value={router?.instructionsFile ?? ''}
        onOpen={() => openHomeSettings('general', null)}
      />
      <ContextCard
        icon={Users}
        title={t('passero.homePanel.role', 'Role')}
        value={router?.role ?? ''}
        onOpen={() => openHomeSettings('general', null)}
      />
      <ContextCard
        icon={Brain}
        title={t('passero.homePanel.memory', 'Memory')}
        value={t('passero.homePanel.memoryCount', 'MEMORY.md · {{count}} files', {
          count: router?.memoryFiles ?? 0
        })}
        onOpen={() => openHomeSettings('memory', null)}
      />
      {filesHeading}
      {(router?.files ?? []).map((f) => (
        <FileRow key={f.name} file={f} at={['router']} />
      ))}
    </div>
  )
}

export function ReportView({ owner, view }: { owner: OwnerKey; view: string }): React.JSX.Element {
  const t = useTranslate()
  const items = usePageItems(owner)
  const project = useProject(owner)
  const done = items.filter((i) => i.status === 'done')
  const running = items.filter((i) => i.status === 'run')
  const today = new Date(useNow(60_000))
  const date = `${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  const title =
    view === 'report'
      ? t('passero.homePanel.reportTitle', 'Daily report · {{date}}', { date })
      : t('passero.homePanel.weekTitle', 'Weekly report · {{name}}', { name: project?.name ?? '' })
  return (
    <div className="scrollbar-sleek" data-hp="body">
      <div data-hp="rep">
        <h4>
          <ChartNoAxesColumn size={15} />
          {title}
        </h4>
        <div data-hp="kpis">
          <Kpi value={done.length} label={t('passero.homePanel.groups.done', 'Resolved')} />
          <Kpi value={countWaiting(items)} label={t('passero.homePanel.waiting', 'Waiting')} />
          <Kpi value={countRunning(items)} label={t('passero.homePanel.groups.run', 'Working')} />
        </div>
        {done.slice(0, 5).map((item) => (
          <ReportLine key={item.id} item={item} withOwner={owner === 'router'} />
        ))}
        {running.slice(0, 3).map((item) => (
          <div key={item.id} data-hp="line">
            <Clock size={13} />
            <span>
              {t('passero.homePanel.runningLine', '{{title}}: {{summary}}', {
                title: item.title,
                summary: item.summary
              })}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function Kpi({ value, label }: { value: number; label: string }): React.JSX.Element {
  return (
    <div data-hp="kpi">
      <b>{value}</b>
      <span>{label}</span>
    </div>
  )
}

function ReportLine({
  item,
  withOwner
}: {
  item: WorkItem
  withOwner: boolean
}): React.JSX.Element {
  const owner = useOwnerLabel(item)
  return (
    <div data-hp="line">
      <Check size={13} />
      <span>{withOwner ? `${item.title} · ${owner}` : item.title}</span>
    </div>
  )
}
