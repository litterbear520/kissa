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
import { useTranslate } from '@/i18n/use-translate'
import { getIntlLocale } from '@/i18n/i18n'
import { appStoreActions } from '@/store/actions'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useShallow } from '@/store/shallow'
import type { OwnerKey, Project } from '../model'
import { homeActions, useHomeStore } from '../store'
import { AgentMark, agentName } from './agents'
import { P, SettingBlock, SettingRow, SwitchRow } from './settings-controls'
import { useSettingsStore, type SettingsHost } from './settings-state'

function HostIcon({ host }: { host: SettingsHost }): React.JSX.Element {
  return host.laptop ? <Laptop size={14} /> : <Server size={14} />
}

export function RouterEnvironment(): React.JSX.Element {
  const t = useTranslate()
  const hosts = useSettingsStore((s) => s.hosts)
  const runsOn = useSettingsStore((s) => s.router?.runsOn)
  const home = hosts.find((h) => h.id === runsOn)
  return (
    <>
      <h4>{t(`${P}.environment`, 'Environment')}</h4>
      {home && (
        <SettingRow label={t(`${P}.routerRunsOn`, 'The Router runs on')}>
          <span className="hp-hostchip">
            <Server size={12} />
            {home.name}
            <span className="hp-dot" data-on={home.online ? '' : undefined} />
          </span>
        </SettingRow>
      )}
      <SettingBlock label={t(`${P}.whereToWork`, 'Where to work')}>
        {hosts.map((h) => (
          <div key={h.id} className="hp-frow">
            <HostIcon host={h} />
            <span>{h.name}</span>
            <span className="hp-dot ml-auto" data-on={h.online ? '' : undefined} />
          </div>
        ))}
      </SettingBlock>
    </>
  )
}

export function ProjectEnvironment({ project }: { project: Project }): React.JSX.Element {
  const t = useTranslate()
  const hosts = useSettingsStore((s) => s.hosts)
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
      <h4>{t(`${P}.environment`, 'Environment')}</h4>
      <SettingBlock
        label={t(`${P}.repos`, 'Repositories')}
        aside={
          <span className="ml-auto">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" size="xs">
                  <Plus />
                  {t(`${P}.add`, 'Add')}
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
                  {t(`${P}.addFolder`, 'Add a folder…')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </span>
        }
      >
        {project.repos.map((r) => (
          <div key={r} className="hp-frow">
            <Folder size={14} />
            <span>{r}</span>
          </div>
        ))}
        {project.repos.length === 0 && (
          <div className="hp-memit">{t(`${P}.noReposYet`, 'No repositories yet')}</div>
        )}
      </SettingBlock>
      <SettingBlock label={t(`${P}.whereToWork`, 'Where to work')}>
        {hosts.map((h, i) => (
          <div key={h.id} className="hp-frow">
            <HostIcon host={h} />
            <span>{h.name}</span>
            {i === 0 && <span data-hp-dim="">{t(`${P}.default`, 'Default')}</span>}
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
  const rows = useSettingsStore((s) => s.usage[owner]) ?? []
  const titles = useHomeStore(
    useShallow((s) => rows.map((r) => (r.who === 'lead' ? '' : (s.items[r.who]?.title ?? ''))))
  )
  const tokens = new Intl.NumberFormat(getIntlLocale(), {
    notation: 'compact',
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  })
  const total = rows.reduce((sum, r) => sum + r.tokens, 0)
  const byAgent = new Map<string, number>()
  for (const r of rows) {
    byAgent.set(r.agent, (byAgent.get(r.agent) ?? 0) + r.tokens)
  }
  const lead = owner === 'router' ? 'Router' : 'Lead'
  return (
    <>
      <h4>{t(`${P}.usage`, 'Usage')}</h4>
      <div className="hp-row">
        <b className="hp-big">{tokens.format(total)}</b>
        <span data-hp-dim="">{t(`${P}.tokensThisWeek`, 'Tokens · this week')}</span>
      </div>
      {total > 0 && (
        <>
          <div className="hp-ubar">
            {[...byAgent].map(([agent, n]) => (
              <i key={agent} data-agent={agent} style={{ flex: n }} />
            ))}
          </div>
          <div className="hp-ulegend">
            {[...byAgent].map(([agent, n]) => (
              <span key={agent}>
                <i data-agent={agent} />
                {agentName(agent)} {tokens.format(n)}
              </span>
            ))}
          </div>
        </>
      )}
      <table className="hp-utab">
        <thead>
          <tr>
            <th>{t(`${P}.who`, 'Who')}</th>
            <th>agent</th>
            <th data-num="">Token</th>
            <th data-num="">{t(`${P}.share`, 'Share')}</th>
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
  return (
    <>
      <h4>{t(`${P}.advanced`, 'Advanced')}</h4>
      {!isRouter && (
        <SettingRow label={t(`${P}.pauseProject`, 'Pause Project')}>
          <Button type="button" variant="outline" size="xs">
            <Pause />
            {t(`${P}.pause`, 'Pause')}
          </Button>
        </SettingRow>
      )}
      <SettingRow
        label={
          isRouter
            ? t(`${P}.restartRouter`, 'Restart the Router')
            : t(`${P}.restartLead`, 'Restart the Lead')
        }
      >
        <Button type="button" variant="outline" size="xs">
          <RefreshCw />
          {t(`${P}.restart`, 'Restart')}
        </Button>
      </SettingRow>
      <SwitchRow
        owner={owner}
        name="explainOptions"
        label={t(`${P}.explainOptions`, 'Explain each option when you need to decide')}
      />
    </>
  )
}
