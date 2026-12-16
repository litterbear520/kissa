import { useRef, useState } from 'react'
import { Folder, MessageCircle, Plus, SquareTerminal, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useShallow } from '@/store/shallow'
import { GLYPH_CHOICES, ProjectGlyph } from '../glyphs'
import type { ProjectFile, Surface } from '../model'
import { homeActions, type NewProjectPrefill } from '../store'
import { closeHomeDialog } from '../dialog-requests'
import { AgentMark, LEAD_AGENTS, agentName } from './agents'
import { CloseButton, HomeDialogShell } from './dialog-shell'
import { buildProject, fileOf } from './new-project'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'

const P = 'passero.projectPages'
const DEFAULT_GLYPH = 2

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
    ['chat', MessageCircle, t(`${P}.chat`, 'Chat')],
    ['terminal', SquareTerminal, t(`${P}.terminal`, 'Terminal')]
  ] as const
  return (
    <div className="hp-seg" data-locked={locked ? '' : undefined}>
      {options.map(([surface, Icon, label]) => (
        <button
          key={surface}
          type="button"
          aria-pressed={value === surface}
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
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const add = (list: FileList | null): void => onAdd([...(list ?? [])].map((f) => fileOf(f.name)))
  return (
    <button
      type="button"
      className="hp-drop"
      data-over={over ? '' : undefined}
      onClick={() => input.current?.click()}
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
        <span className="hp-files">
          {files.map((f) => (
            <span key={f.name}>{f.name}</span>
          ))}
        </span>
      ) : (
        <span>{t(`${P}.dropFiles`, 'Drop files or folders')}</span>
      )}
      <input ref={input} type="file" multiple hidden onChange={(e) => add(e.currentTarget.files)} />
    </button>
  )
}

function NewProjectForm({ prefill }: { prefill: NewProjectPrefill | null }): React.JSX.Element {
  const t = useTranslate()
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
  const [files, setFiles] = useState<ProjectFile[]>([])
  const repoChoices = [...knownRepos, ...repos.filter((r) => !knownRepos.includes(r))]
  const ready = name.trim().length > 0

  const create = (): void => {
    if (!ready) {
      return
    }
    const ci = repos[0]
      ? t(`${P}.ciOf`, 'CI on the default branch of {{repo}}', { repo: repos[0] })
      : null
    const project = buildProject(
      { name, goal, repos, glyph: GLYPH_CHOICES[glyph], agent, surface, files },
      createNonSecureContextUuid(),
      ci
    )
    homeActions.addProject(project)
    if (prefill?.moveWorkerId) {
      homeActions.moveToProject(prefill.moveWorkerId, project.id)
    }
    closeHomeDialog()
  }
  const toggleRepo = (repo: string): void =>
    setRepos((list) => (list.includes(repo) ? list.filter((r) => r !== repo) : [...list, repo]))

  return (
    <div className="hp-dlg">
      <div className="hp-dlg-h">
        {t(`${P}.newProject`, 'New Project')}
        <CloseButton />
      </div>
      <div className="hp-fl">{t(`${P}.name`, 'Name')}</div>
      <div className="hp-namebox">
        <ProjectGlyph glyph={GLYPH_CHOICES[glyph]} size="lg" />
        <input
          autoFocus
          value={name}
          placeholder={t(`${P}.namePlaceholder`, 'Blog redesign')}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              create()
            }
          }}
        />
      </div>
      <div className="hp-iconpick">
        {GLYPH_CHOICES.map((g, i) => (
          <button
            key={g.icon}
            type="button"
            aria-label={g.icon}
            aria-pressed={i === glyph}
            onClick={() => setGlyph(i)}
          >
            <ProjectGlyph glyph={g} />
          </button>
        ))}
      </div>
      <div className="hp-fl">
        {t(`${P}.goal`, 'What to do')}
        <span>{t(`${P}.optional`, 'Optional')}</span>
      </div>
      <textarea
        className="hp-inp"
        rows={2}
        value={goal}
        placeholder={t(
          `${P}.goalPlaceholder`,
          'Give the blog home and article pages the new look; old links must still open'
        )}
        onChange={(e) => setGoal(e.target.value)}
      />
      <div className="hp-fl">{t(`${P}.repos`, 'Repositories')}</div>
      <div className="hp-chips">
        {repoChoices.map((repo) => (
          <button
            key={repo}
            type="button"
            className="hp-chip"
            aria-pressed={repos.includes(repo)}
            onClick={() => toggleRepo(repo)}
          >
            <Folder size={13} />
            {repo}
          </button>
        ))}
        <button
          type="button"
          className="hp-chip"
          aria-label={t(`${P}.addRepo`, 'Add a repository or folder')}
          onClick={() => appStoreActions.openModal('add-repo')}
        >
          <Plus size={13} />
        </button>
      </div>
      <div className="hp-fl">
        {t(`${P}.files`, 'Files')}
        <span>{t(`${P}.optional`, 'Optional')}</span>
      </div>
      <FileDrop files={files} onAdd={(more) => setFiles((list) => [...list, ...more])} />
      <div className="hp-fl">Lead</div>
      <div className="hp-row">
        {LEAD_AGENTS.map((a) => (
          <button
            key={a}
            type="button"
            className="hp-agent"
            aria-pressed={agent === a}
            onClick={() => setAgent(a)}
          >
            <AgentMark agent={a} size={15} />
            {agentName(a)}
          </button>
        ))}
        <span className="hp-grow" />
        <SurfaceToggle value={surface} onChange={setSurface} />
      </div>
      <div className="hp-foot">
        <Button type="button" variant="outline" size="sm" onClick={closeHomeDialog}>
          {t(`${P}.cancel`, 'Cancel')}
        </Button>
        <Button type="button" size="sm" disabled={!ready} onClick={create}>
          {t(`${P}.newProject`, 'New Project')}
        </Button>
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
    <HomeDialogShell title={t(`${P}.newProject`, 'New Project')} wide={false}>
      <NewProjectForm prefill={prefill} />
    </HomeDialogShell>
  )
}
