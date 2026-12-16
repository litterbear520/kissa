import { Folder, Laptop, Pause, Plus, RefreshCw, Server } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Switch } from '@/components/ui/switch'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useShallow } from '@/store/shallow'
import { projectIdOf, type OwnerKey, type Project } from '../model'
import { restartRouter } from '../backend/home-setup'
import { pauseLead, startLead } from '../backend/project-leads'
import { homeActions, useHomeStore } from '../store'
import { AgentMark, agentName } from './agents'
import { SettingBlock, SettingRow, SwitchRow } from './settings-controls'
import { useSettingsStore, type WorkPlace } from './settings-state'

function PlaceIcon({ place }: { place: WorkPlace }): React.JSX.Element {
  return place.laptop ? <Laptop size={14} /> : <Server size={14} />
}

export function RouterEnvironment(): React.JSX.Element {
  const t = useTranslate()
  const places = useSettingsStore((s) => s.places)
  const runsOn = useSettingsStore((s) => s.router?.runsOn)
  const home = places.find((h) => h.id === runsOn)
  return (
    <>
      <h4>{t('passero.projectPages.environment', 'Environment')}</h4>
      {home && (
        <SettingRow label={t('passero.projectPages.routerRunsOn', 'Runs on')}>
          <span data-hp="hostchip">
            <Server size={12} />
            {home.name}
            <span data-hp="dot" data-on={home.online ? '' : undefined} />
          </span>
        </SettingRow>
      )}
      <SettingBlock label={t('passero.projectPages.whereToWork', 'Environment')}>
        {places.map((h) => (
          <div key={h.id} data-hp="frow">
            <PlaceIcon place={h} />
            <span>{h.name}</span>
            <span data-hp="dot" className="ml-auto" data-on={h.online ? '' : undefined} />
          </div>
        ))}
      </SettingBlock>
    </>
  )
}

export function ProjectEnvironment({ project }: { project: Project }): React.JSX.Element {
  const t = useTranslate()
  const places = useSettingsStore((s) => s.places)
  const known = useAppStoreKey(
    'repos',
    useShallow((repos) => [...new Set(repos.map((r) => r.displayName))])
  )
  const addable = known.filter((r) => !project.repos.includes(r))
  const setHost = (id: string, on: boolean): void =>
    homeActions.updateProject(project.id, {
      hosts: on ? [...project.hosts, id] : project.hosts.filter((h) => h !== id)
    })
  return (
    <>
      <h4>{t('passero.projectPages.environment', 'Environment')}</h4>
      <SettingBlock
        label={t('passero.projectPages.repos', 'Repositories')}
        aside={
          <span className="ml-auto">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" size="xs">
                  <Plus />
                  {t('passero.projectPages.add', 'Add')}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {addable.map((repo) => (
                  <DropdownMenuItem
                    key={repo}
                    onSelect={() =>
                      homeActions.updateProject(project.id, { repos: [...project.repos, repo] })
                    }
                  >
                    <Folder />
                    {repo}
                  </DropdownMenuItem>
                ))}
                {addable.length > 0 && <DropdownMenuSeparator />}
                <DropdownMenuItem onSelect={() => appStoreActions.openModal('add-repo')}>
                  <Plus />
                  {t('passero.projectPages.addFolder', 'Add a folder…')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </span>
        }
      >
        {project.repos.map((r) => (
          <div key={r} data-hp="frow">
            <Folder size={14} />
            <span>{r}</span>
          </div>
        ))}
        {project.repos.length === 0 && (
          <div data-hp="memit">{t('passero.projectPages.noReposYet', 'No repositories yet')}</div>
        )}
      </SettingBlock>
      <SettingBlock label={t('passero.projectPages.whereToWork', 'Environment')}>
        {places.map((h, i) => (
          <div key={h.id} data-hp="frow">
            <PlaceIcon place={h} />
            <span>{h.name}</span>
            {i === 0 && <span data-hp-dim="">{t('passero.projectPages.default', 'Default')}</span>}
            <Switch
              data-hp-switch=""
              className="ml-auto"
              aria-label={h.name}
              checked={project.hosts.includes(h.id)}
              onCheckedChange={(on) => setHost(h.id, on)}
            />
          </div>
        ))}
      </SettingBlock>
    </>
  )
}

export function UsageSection({ owner }: { owner: OwnerKey }): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const rows = useSettingsStore((s) => s.usage[owner]) ?? []
  const titles = useHomeStore(
    useShallow((s) => rows.map((r) => (r.who === 'lead' ? '' : (s.items[r.who]?.title ?? ''))))
  )
  const tokens = new Intl.NumberFormat(locale, {
    notation: 'compact',
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  })
  const total = rows.reduce((sum, r) => sum + r.tokens, 0)
  const byAgent = new Map<string, number>()
  for (const r of rows) {
    byAgent.set(r.agent, (byAgent.get(r.agent) ?? 0) + r.tokens)
  }
  const lead =
    owner === 'router'
      ? t('passero.projectPages.router', 'Router')
      : t('passero.projectPages.lead', 'Lead')
  return (
    <>
      <h4>{t('passero.projectPages.usage', 'Usage')}</h4>
      <div data-hp="row">
        <b data-hp="big">{tokens.format(total)}</b>
        <span data-hp-dim="">{t('passero.projectPages.tokensThisWeek', 'Tokens · this week')}</span>
      </div>
      {total > 0 && (
        <>
          <div data-hp="ubar">
            {[...byAgent].map(([agent, n]) => (
              <i key={agent} data-agent={agent} style={{ flex: n }} />
            ))}
          </div>
          <div data-hp="ulegend">
            {[...byAgent].map(([agent, n]) => (
              <span key={agent}>
                <i data-agent={agent} />
                {agentName(agent)} {tokens.format(n)}
              </span>
            ))}
          </div>
        </>
      )}
      <table data-hp="utab">
        <thead>
          <tr>
            <th>{t('passero.projectPages.who', 'Name')}</th>
            <th>{t('passero.projectPages.colAgent', 'Agent')}</th>
            <th data-num="">{t('passero.projectPages.colTokens', 'Token')}</th>
            <th data-num="">{t('passero.projectPages.share', 'Share')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.who}>
              <td>{r.who === 'lead' ? lead : titles[i]}</td>
              <td>
                <AgentMark agent={r.agent} size={13} />
              </td>
              <td data-num="">{tokens.format(r.tokens)}</td>
              <td data-num="">{Math.round((r.tokens / total) * 100)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

export function AdvancedSection({ owner }: { owner: OwnerKey }): React.JSX.Element {
  const t = useTranslate()
  const isRouter = owner === 'router'
  const project = projectIdOf(owner)
  const restart = (): void => {
    void (project === null ? restartRouter() : startLead(project, undefined, true)).catch(() => {})
  }
  return (
    <>
      <h4>{t('passero.projectPages.advanced', 'Advanced')}</h4>
      {!isRouter && (
        <SettingRow label={t('passero.projectPages.pauseProject', 'Pause Project')}>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => void pauseLead(project).catch(() => {})}
          >
            <Pause />
            {t('passero.projectPages.pause', 'Pause')}
          </Button>
        </SettingRow>
      )}
      <SettingRow
        label={
          isRouter
            ? t('passero.projectPages.restartRouter', 'Restart the Router')
            : t('passero.projectPages.restartLead', 'Restart the Lead')
        }
      >
        <Button type="button" variant="outline" size="xs" onClick={restart}>
          <RefreshCw />
          {t('passero.projectPages.restart', 'Restart')}
        </Button>
      </SettingRow>
      <SwitchRow
        owner={owner}
        name="explainOptions"
        label={t(
          'passero.projectPages.explainOptions',
          'Explain each option when you need to decide'
        )}
      />
    </>
  )
}
