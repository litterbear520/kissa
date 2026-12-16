import { useState } from 'react'
import { Folder, MessageCircle, Plus, SquareTerminal, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useShallow } from '@/store/shallow'
import { GLYPH_CHOICES, ProjectGlyph } from '../glyphs'
import type { LaunchConfig, ProjectFile, Surface } from '../model'
import { homeActions, type NewProjectPrefill } from '../store'
import { closeHomeDialog } from '../dialog-requests'
import { goHome } from '../navigation'
import { AgentMark, LEAD_AGENTS, agentName } from './agents'
import { CloseButton, HomeDialogShell } from './dialog-shell'
import { buildProject, fileOf, workerOf } from './new-project'
import { LaunchPicker } from './launch-picker'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import { currentHomePath, homeLoaded } from '../backend/home-state'
import { createProject } from '../backend/home-projects'

const DEFAULT_GLYPH = 2

// The draft left behind to set up the Router comes back the next time the form opens.
let parked: NewProjectPrefill | null = null

export function SurfaceToggle({
  value,
  onChange,
  locked = false,
  iconSize = 13
}: {
  value: Surface
  onChange?: (surface: Surface) => void
  locked?: boolean
  iconSize?: number
}): React.JSX.Element {
  const t = useTranslate()
  const options = [
    ['chat', MessageCircle, t('passero.projectPages.chat', 'Chat')],
    ['terminal', SquareTerminal, t('passero.projectPages.terminal', 'Terminal')]
  ] as const
  return (
    <div
      data-hp="seg"
      role="listbox"
      aria-orientation="horizontal"
      data-locked={locked ? '' : undefined}
    >
      {options.map(([surface, Icon, label]) => (
        <button
          key={surface}
          type="button"
          role="option"
          aria-selected={value === surface}
          disabled={locked && value !== surface}
          onClick={() => !locked && onChange?.(surface)}
        >
          <Icon size={iconSize} />
          {label}
        </button>
      ))}
    </div>
  )
}

function FileDrop({
  files,
  onAdd
}: {
  files: ProjectFile[]
  onAdd: (files: ProjectFile[]) => void
}): React.JSX.Element {
  const t = useTranslate()
  const [over, setOver] = useState(false)
  const add = (list: FileList | null): void => onAdd([...(list ?? [])].map((f) => fileOf(f.name)))
  const pick = async (): Promise<void> => {
    const paths = await window.api.shell.pickAttachments()
    onAdd(paths.map((p) => fileOf(p.split(/[\\/]/).pop() ?? p)))
  }
  return (
    <button
      type="button"
      data-hp="pg-drop"
      data-over={over ? '' : undefined}
      onClick={() => void pick()}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        add(e.dataTransfer.files)
      }}
    >
      <Upload size={16} />
      {files.length > 0 ? (
        <span data-hp="files">
          {files.map((f) => (
            <span key={f.name}>{f.name}</span>
          ))}
        </span>
      ) : (
        <span>{t('passero.projectPages.dropFiles', 'Drop files or folders')}</span>
      )}
    </button>
  )
}

function NewProjectForm({
  prefill: given
}: {
  prefill: NewProjectPrefill | null
}): React.JSX.Element {
  const t = useTranslate()
  const [prefill] = useState(() => given ?? parked)
  const knownRepos = useAppStoreKey(
    'repos',
    useShallow((repos) => [...new Set(repos.map((r) => r.displayName))])
  )
  const [name, setName] = useState(prefill?.name ?? '')
  const [goal, setGoal] = useState(prefill?.goal ?? '')
  const [repos, setRepos] = useState<string[]>(prefill?.repos ?? [])
  const [glyph, setGlyph] = useState(() => {
    const i = GLYPH_CHOICES.findIndex((g) => g.icon === prefill?.glyph)
    return i === -1 ? DEFAULT_GLYPH : i
  })
  const [agent, setAgent] = useState<string>('claude')
  const [surface, setSurface] = useState<Surface>('chat')
  const [worker, setWorker] = useState<LaunchConfig | null>(null)
  const workerShown = workerOf({ agent, surface, worker })
  const [files, setFiles] = useState<ProjectFile[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [noHome, setNoHome] = useState(false)
  const repoChoices = [...knownRepos, ...repos.filter((r) => !knownRepos.includes(r))]
  const ready = name.trim().length > 0

  const create = async (): Promise<void> => {
    if (!ready || busy) {
      return
    }
    setBusy(true)
    setError(null)
    await homeLoaded()
    if (!currentHomePath()) {
      setNoHome(true)
      setBusy(false)
      return
    }
    const ci = repos[0]
      ? t('passero.projectPages.ciOf', 'CI on the default branch of {{repo}}', { repo: repos[0] })
      : null
    const project = buildProject(
      { name, goal, repos, glyph: GLYPH_CHOICES[glyph], agent, surface, worker, files },
      createNonSecureContextUuid(),
      ci
    )
    try {
      const id = await createProject(project)
      if (prefill?.moveWorkerId) {
        homeActions.moveToProject(prefill.moveWorkerId, id)
      }
      parked = null
      closeHomeDialog()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setBusy(false)
    }
  }
  const setUpRouter = (): void => {
    parked = { ...prefill, name, goal, repos, glyph: GLYPH_CHOICES[glyph].icon }
    closeHomeDialog()
    goHome({ kind: 'router' })
  }
  const toggleRepo = (repo: string): void =>
    setRepos((list) => (list.includes(repo) ? list.filter((r) => r !== repo) : [...list, repo]))

  return (
    <div data-hp="dlg">
      <div data-hp="dlg-h">
        {t('passero.projectPages.newProject', 'New Project')}
        <CloseButton />
      </div>
      <div data-hp="fl">{t('passero.projectPages.name', 'Name')}</div>
      <div data-hp="namebox">
        <ProjectGlyph glyph={GLYPH_CHOICES[glyph]} size="lg" />
        <input
          autoFocus
          value={name}
          placeholder={t('passero.projectPages.namePlaceholder', 'Blog redesign')}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              void create()
            }
          }}
        />
      </div>
      <div data-hp="iconpick" role="listbox" aria-orientation="horizontal">
        {GLYPH_CHOICES.map((g, i) => (
          <button
            key={g.icon}
            type="button"
            role="option"
            aria-label={g.icon}
            aria-selected={i === glyph}
            onClick={() => setGlyph(i)}
          >
            <ProjectGlyph glyph={g} />
          </button>
        ))}
      </div>
      <div data-hp="fl">
        {t('passero.projectPages.goal', 'What to do')}
        <span>{t('passero.projectPages.optional', 'Optional')}</span>
      </div>
      <textarea
        data-hp="inp"
        rows={2}
        value={goal}
        placeholder={t(
          'passero.projectPages.goalPlaceholder',
          'Give the blog home and article pages the new look; old links must still open'
        )}
        onChange={(e) => setGoal(e.target.value)}
      />
      <div data-hp="fl">{t('passero.projectPages.repos', 'Repositories')}</div>
      <div data-hp="chips">
        {repoChoices.map((repo) => (
          <button
            key={repo}
            type="button"
            data-hp="chip"
            aria-pressed={repos.includes(repo)}
            onClick={() => toggleRepo(repo)}
          >
            <Folder size={13} />
            {repo}
          </button>
        ))}
        <button
          type="button"
          data-hp="chip"
          aria-label={t('passero.projectPages.addRepo', 'Add a repository or folder')}
          onClick={() => appStoreActions.openModal('add-repo')}
        >
          <Plus size={13} />
        </button>
      </div>
      <div data-hp="fl">
        {t('passero.projectPages.files', 'Files')}
        <span>{t('passero.projectPages.optional', 'Optional')}</span>
      </div>
      <FileDrop files={files} onAdd={(more) => setFiles((list) => [...list, ...more])} />
      <div data-hp="fl">{t('passero.projectPages.lead', 'Lead')}</div>
      <div data-hp="row">
        <div role="listbox" aria-orientation="horizontal" className="contents">
          {LEAD_AGENTS.map((a) => (
            <button
              key={a}
              type="button"
              role="option"
              data-hp="agent"
              aria-selected={agent === a}
              onClick={() => setAgent(a)}
            >
              <AgentMark agent={a} size={15} />
              {agentName(a)}
            </button>
          ))}
        </div>
        <span data-hp="pg-grow" />
        <SurfaceToggle value={surface} onChange={setSurface} />
      </div>
      <div data-hp="fl">{t('passero.projectPages.workerDefault', 'Worker default')}</div>
      <div data-hp="row">
        <LaunchPicker launch={workerShown} worktreeId={null} onChange={setWorker} />
        <span data-hp="pg-grow" />
        <SurfaceToggle
          value={workerShown.surface}
          onChange={(next) => setWorker({ ...workerShown, surface: next })}
        />
      </div>
      {noHome || error ? (
        <p data-hp-error="">
          {noHome
            ? t('passero.homeBackend.noHome', 'Set up the Router first')
            : t(
                'passero.homeBackend.createFailedWith',
                'Could not create this Project: {{message}}',
                {
                  message: error
                }
              )}
        </p>
      ) : null}
      <div data-hp="foot">
        <Button type="button" variant="outline" size="sm" onClick={closeHomeDialog}>
          {t('passero.projectPages.cancel', 'Cancel')}
        </Button>
        {noHome ? (
          <Button type="button" size="sm" onClick={setUpRouter}>
            {t('passero.homeBackend.setUpRouter', 'Set up the Router')}
          </Button>
        ) : (
          <Button type="button" size="sm" disabled={!ready || busy} onClick={() => void create()}>
            {t('passero.projectPages.newProject', 'New Project')}
          </Button>
        )}
      </div>
    </div>
  )
}

export function NewProjectDialog({
  prefill
}: {
  prefill: NewProjectPrefill | null
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <HomeDialogShell title={t('passero.projectPages.newProject', 'New Project')} wide={false}>
      <NewProjectForm prefill={prefill} />
    </HomeDialogShell>
  )
}
