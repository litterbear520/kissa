import { useState } from 'react'
import { ArrowUp, ExternalLink, FileText, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { getIntlLocale } from '@/i18n/i18n'
import { formatUiRelativeTime } from '@/i18n/relative-time-format'
import type { OwnerKey, Project, RouterConfig } from '../model'
import { homeActions } from '../store'
import {
  P,
  SettingBlock,
  SettingRow,
  SettingSwitchControl,
  SwitchRow,
  formatKb
} from './settings-controls'
import { useSettingsStore } from './settings-state'

const GOAL_MAX = 8000
const count = new Intl.NumberFormat('en-US')
const CHANNEL_NAMES: Record<string, string> = { qq: 'QQ', discord: 'Discord', slack: 'Slack' }

export function NotificationsSection({
  owner,
  router
}: {
  owner: OwnerKey
  router: RouterConfig | null
}): React.JSX.Element {
  const t = useTranslate()
  const isRouter = owner === 'router'
  const channels = (router?.channels ?? []).map((c) => CHANNEL_NAMES[c] ?? c)
  return (
    <>
      <h4>{t(`${P}.notifications`, 'Notifications')}</h4>
      <SwitchRow
        owner={owner}
        name="notify"
        label={
          isRouter
            ? t(`${P}.notifyRouter`, 'Get notifications from the Router')
            : t(`${P}.notifyProject`, 'Get notifications from this Project')
        }
      />
      <SwitchRow
        owner={owner}
        name="notifyDecide"
        label={t(`${P}.notifyDecide`, 'Waiting for you to decide')}
      />
      <SwitchRow
        owner={owner}
        name="notifyReview"
        label={t(`${P}.notifyReview`, 'Done, waiting for your review')}
      />
      <SwitchRow
        owner={owner}
        name="notifyLead"
        label={
          isRouter
            ? t(`${P}.notifyRouterMessages`, 'Messages from the Router')
            : t(`${P}.notifyLeadMessages`, 'Messages from the Lead')
        }
      />
      <SwitchRow
        owner={owner}
        name="notifyWorker"
        label={t(`${P}.notifyWorker`, 'Replies from Workers')}
      />
      {channels.length > 0 && (
        <SwitchRow
          owner={owner}
          name="notifyChannels"
          label={t(`${P}.notifyChannels`, 'Also send to {{channels}}', {
            channels: channels.join(t(`${P}.and`, ' and '))
          })}
        />
      )}
    </>
  )
}

function tidyTime(at: number, t: ReturnType<typeof useTranslate>): string {
  const when = new Date(at)
  const time = when.toLocaleTimeString(getIntlLocale(), {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  })
  return when.toDateString() === new Date().toDateString()
    ? t(`${P}.todayAt`, 'Today {{time}}', { time })
    : `${when.toLocaleDateString(getIntlLocale())} ${time}`
}

export function RouterMemory({ router }: { router: RouterConfig }): React.JSX.Element {
  const t = useTranslate()
  const facts = useSettingsStore((s) => s.router)
  const tidy = router.automations.find((a) => a.icon === 'moon')
  return (
    <>
      <h4>{t(`${P}.memory`, 'Memory')}</h4>
      {facts && (
        <SettingRow label="MEMORY.md">
          <span data-hp-dim="">
            {t(`${P}.memoryFiles`, '{{count}} files', { count: facts.memoryFiles })} ·{' '}
            {formatKb(facts.memoryBytes)}
          </span>
          <Button type="button" variant="outline" size="xs">
            <ExternalLink />
            {t(`${P}.open`, 'Open')}
          </Button>
        </SettingRow>
      )}
      <SettingRow label={t(`${P}.tidyMemory`, 'Tidy memory')}>
        {tidy && <span data-hp-dim="">{tidy.schedule}</span>}
        <SettingSwitchControl
          owner="router"
          name="tidyMemory"
          label={t(`${P}.tidyMemory`, 'Tidy memory')}
        />
      </SettingRow>
      {facts?.lastTidy && (
        <SettingRow label={t(`${P}.lastTidy`, 'Last tidy')}>
          <span data-hp-dim="">
            {tidyTime(facts.lastTidy.at, t)} ·{' '}
            {t(`${P}.netSaved`, '{{size}} smaller', { size: formatKb(facts.lastTidy.savedBytes) })}
          </span>
          <Button type="button" variant="outline" size="xs">
            <Undo2 />
            {t(`${P}.undo`, 'Undo')}
          </Button>
        </SettingRow>
      )}
    </>
  )
}

export function ProjectMemory({ project }: { project: Project }): React.JSX.Element {
  const t = useTranslate()
  const [note, setNote] = useState('')
  const [openedAt] = useState(() => Date.now())
  const updatedAt = useSettingsStore((s) => s.memoryUpdatedAt[`project:${project.id}`])
  const remember = (): void => {
    const text = note.trim()
    if (text) {
      homeActions.updateProject(project.id, { memory: [...project.memory, text] })
      setNote('')
    }
  }
  return (
    <>
      <h4>{t(`${P}.memory`, 'Memory')}</h4>
      <SettingBlock
        label={t(`${P}.initialGoal`, 'Initial goal')}
        aside={
          <span className="hp-cnt">
            {count.format(project.goal.length)} / {count.format(GOAL_MAX)}
          </span>
        }
      >
        <textarea
          className="hp-inp"
          rows={3}
          maxLength={GOAL_MAX}
          value={project.goal}
          aria-label={t(`${P}.initialGoal`, 'Initial goal')}
          onChange={(e) => homeActions.updateProject(project.id, { goal: e.target.value })}
        />
      </SettingBlock>
      <SettingBlock
        label={t(`${P}.autoMemory`, 'Automatic memory')}
        aside={
          <span className="ml-auto">
            <Button type="button" variant="outline" size="xs">
              {t(`${P}.memoryFromWorkers`, 'Fill memory from all Workers')}
            </Button>
          </span>
        }
      >
        <div className="hp-frow">
          <FileText size={14} />
          <span>MEMORY.md</span>
          {updatedAt !== undefined && (
            <span className="hp-faint ml-auto text-2xs">
              {formatUiRelativeTime(updatedAt - openedAt)}
            </span>
          )}
        </div>
        {project.memory.map((m) => (
          <div key={m} className="hp-memit">
            {m}
          </div>
        ))}
      </SettingBlock>
      <div className="hp-composer">
        <textarea
          rows={1}
          value={note}
          placeholder={t(
            `${P}.rememberPlaceholder`,
            'Ask the Lead to remember something, like: releases go out on Tuesdays'
          )}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              remember()
            }
          }}
        />
        <div className="hp-row">
          <button
            type="button"
            className="hp-send"
            aria-label={t(`${P}.remember`, 'Remember')}
            onClick={remember}
          >
            <ArrowUp size={15} />
          </button>
        </div>
      </div>
    </>
  )
}
