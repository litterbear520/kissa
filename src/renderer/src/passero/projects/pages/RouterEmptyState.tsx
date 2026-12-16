import { useState } from 'react'
import { Folder, FolderPlus, Lock, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { RouterGlyph } from '../glyphs'
import type { Surface } from '../model'
import { AgentMark, LEAD_AGENTS, agentName } from './agents'
import { SurfaceToggle } from './NewProjectDialog'
import './pages.css'

// The Home repo holds router/ and projects/<name>/; an existing registered repo or a new one by name.
export type HomeRepoChoice =
  | { kind: 'existing'; repoId: string; path: string }
  | { kind: 'new'; name: string }

export type SetupHomeArgs = { repo: HomeRepoChoice; agent: string; surface: Surface }

type HomeSetupModule = { setupHome: (args: SetupHomeArgs) => Promise<void> }

// Lazy and optional: backend/home-setup.ts lands on another branch; until then the glob is empty.
const HOME_SETUP = import.meta.glob<HomeSetupModule>('../backend/home-setup.ts')

async function setupHome(args: SetupHomeArgs): Promise<void> {
  const load = Object.values(HOME_SETUP)[0]
  if (!load) {
    throw new Error('home setup is not available')
  }
  await (await load()).setupHome(args)
}

// null when the Router is set up, else the reason it is not.
async function setupError(args: SetupHomeArgs): Promise<string | null> {
  try {
    await setupHome(args)
    return null
  } catch (err) {
    return err instanceof Error ? err.message : String(err)
  }
}

type RepoPick = { kind: 'existing'; repoId: string } | { kind: 'new' } | null

/** The Router page before a Router exists: pick the Home repo, the Router's agent and surface, then start. */
export function RouterEmptyState({
  initialPick = null
}: {
  initialPick?: RepoPick
}): React.JSX.Element {
  const t = useTranslate()
  const repos = useAppStoreKey('repos')
  const [pick, setPick] = useState<RepoPick>(initialPick)
  const [newName, setNewName] = useState('home')
  const [agent, setAgent] = useState<string>('claude')
  const [surface, setSurface] = useState<Surface>('terminal')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const picked = pick?.kind === 'existing' ? repos.find((r) => r.id === pick.repoId) : undefined
  const choice: HomeRepoChoice | null = picked
    ? { kind: 'existing', repoId: picked.id, path: picked.path }
    : pick?.kind === 'new' && newName.trim()
      ? { kind: 'new', name: newName.trim() }
      : null

  const start = async (): Promise<void> => {
    if (!choice || busy) {
      return
    }
    setBusy(true)
    setError(null)
    setError(await setupError({ repo: choice, agent, surface }))
    setBusy(false)
  }

  return (
    <div data-hp-root="" data-hp="page" className="scrollbar-sleek">
      <div data-hp="setup">
        <RouterGlyph size={34} />
        <h2>{t('passero.projectPages.setupTitle', 'Set up the Router')}</h2>
        <p>
          {t(
            'passero.projectPages.setupBody',
            'The Router and every Project live in one git repo: the Router in router/, each Project under projects/.'
          )}
        </p>
        <div data-hp="fl">{t('passero.projectPages.homeRepo', 'Home repo')}</div>
        <div data-hp="chips">
          {repos.map((repo) => (
            <button
              key={`${repo.id}:${repo.executionHostId ?? ''}`}
              type="button"
              data-hp="chip"
              aria-pressed={pick?.kind === 'existing' && pick.repoId === repo.id}
              onClick={() => setPick({ kind: 'existing', repoId: repo.id })}
            >
              <Folder size={13} />
              {repo.displayName}
            </button>
          ))}
          <button
            type="button"
            data-hp="chip"
            aria-pressed={pick?.kind === 'new'}
            onClick={() => setPick({ kind: 'new' })}
          >
            <FolderPlus size={13} />
            {t('passero.projectPages.newRepo', 'New repo')}
          </button>
          <button
            type="button"
            data-hp="chip"
            aria-label={t('passero.projectPages.addRepo', 'Add a repository or folder')}
            onClick={() => appStoreActions.openModal('add-repo')}
          >
            <Plus size={13} />
          </button>
        </div>
        {pick?.kind === 'new' && (
          <div data-hp="namebox" className="mt-2">
            <Folder size={14} className="ml-1.5" />
            <input
              value={newName}
              aria-label={t('passero.projectPages.newRepoName', 'New repo name')}
              onChange={(e) => setNewName(e.target.value)}
            />
          </div>
        )}
        <div data-hp="fl">{t('passero.projectPages.router', 'Router')}</div>
        <div data-hp="row">
          {LEAD_AGENTS.map((a) => (
            <button
              key={a}
              type="button"
              data-hp="agent"
              aria-pressed={agent === a}
              onClick={() => setAgent(a)}
            >
              <AgentMark agent={a} size={15} />
              {agentName(a)}
            </button>
          ))}
          <span data-hp="pg-grow" />
          <SurfaceToggle value={surface} onChange={setSurface} />
          <Lock
            size={13}
            data-hp="faint"
            aria-label={t('passero.projectPages.surfaceLocked', 'Set when created')}
          />
        </div>
        {error && (
          <p data-hp-error="">
            {t('passero.projectPages.setupFailed', 'Could not set up the Router: {{message}}', {
              message: error
            })}
          </p>
        )}
        <div data-hp="foot">
          <Button type="button" size="sm" disabled={!choice || busy} onClick={() => void start()}>
            {t('passero.projectPages.startRouter', 'Start the Router')}
          </Button>
        </div>
      </div>
    </div>
  )
}
