import { useState } from 'react'
import { ArrowUp, ExternalLink, FileText, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { formatUiRelativeTime } from '@/i18n/relative-time-format'
import { projectKey, type OwnerKey, type Project, type RouterConfig } from '../model'
import { homeActions } from '../store'
import {
  SaveError,
  SettingBlock,
  SettingRow,
  SettingSwitchControl,
  SwitchRow,
  formatKb,
  useCommitOnBlur
} from './settings-controls'
import { useSettingsStore } from './settings-state'
import { fillMemoryFromWorkers, openHomePath } from '../backend/home-actions'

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
      <h4>{t('passero.projectPages.notifications', 'Notifications')}</h4>
      <SwitchRow
        owner={owner}
        name="notify"
        label={
          isRouter
            ? t('passero.projectPages.notifyRouter', 'Get notifications from the Router')
            : t('passero.projectPages.notifyProject', 'Get notifications from this Project')
        }
      />
      <SwitchRow
        owner={owner}
        name="notifyDecide"
        label={t('passero.projectPages.notifyDecide', 'Waiting for you to decide')}
      />
      <SwitchRow
        owner={owner}
        name="notifyReview"
        label={t('passero.projectPages.notifyReview', 'Waiting for your review')}
      />
      <SwitchRow
        owner={owner}
        name="notifyLead"
        label={
          isRouter
            ? t('passero.projectPages.notifyRouterMessages', 'Messages from the Router')
            : t('passero.projectPages.notifyLeadMessages', 'Messages from the Lead')
        }
      />
      <SwitchRow
        owner={owner}
        name="notifyWorker"
        label={t('passero.projectPages.notifyWorker', 'Replies from Workers')}
      />
      {channels.length > 0 && (
        <SwitchRow
          owner={owner}
          name="notifyChannels"
          label={t('passero.projectPages.notifyChannels', 'Also send to {{channels}}', {
            channels: channels.join(t('passero.projectPages.and', ' and '))
          })}
        />
      )}
    </>
  )
}

function tidyTime(at: number, t: ReturnType<typeof useTranslate>, locale: string): string {
  const when = new Date(at)
  const time = when.toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  })
  return when.toDateString() === new Date().toDateString()
    ? t('passero.projectPages.todayAt', 'Today {{time}}', { time })
    : `${when.toLocaleDateString(locale)} ${time}`
}

export function RouterMemory({ router }: { router: RouterConfig }): React.JSX.Element {
  const t = useTranslate()
  const locale = useIntlLocale()
  const facts = useSettingsStore((s) => s.router)
  const tidy = router.automations.find((a) => a.icon === 'moon')
  return (
    <>
      <h4>{t('passero.projectPages.memory', 'Memory')}</h4>
      {facts && (
        <SettingRow label={t('passero.projectPages.memoryFile', 'MEMORY.md')}>
          <span data-hp-dim="">
            {t('passero.projectPages.memoryFiles', '{{count}} files', { count: facts.memoryFiles })}{' '}
            · {formatKb(facts.memoryBytes)}
          </span>
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => openHomePath('router', 'memory', 'MEMORY.md')}
          >
            <ExternalLink />
            {t('passero.projectPages.open', 'Open')}
          </Button>
        </SettingRow>
      )}
      <SettingRow label={t('passero.projectPages.tidyMemory', 'Tidy memory')}>
        {tidy && <span data-hp-dim="">{tidy.schedule}</span>}
        <SettingSwitchControl
          owner="router"
          name="tidyMemory"
          label={t('passero.projectPages.tidyMemory', 'Tidy memory')}
        />
      </SettingRow>
      {facts?.lastTidy && (
        <SettingRow label={t('passero.projectPages.lastTidy', 'Last tidy')}>
          <span data-hp-dim="">
            {tidyTime(facts.lastTidy.at, t, locale)} ·{' '}
            {t('passero.projectPages.netSaved', '{{size}} smaller', {
              size: formatKb(facts.lastTidy.savedBytes)
            })}
          </span>
          <Button type="button" variant="outline" size="xs">
            <Undo2 />
            {t('passero.projectPages.undo', 'Undo')}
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
  const owner = projectKey(project.id)
  const goal = useCommitOnBlur<HTMLTextAreaElement>(project.goal, (next) =>
    homeActions.updateProject(project.id, { goal: next })
  )
  const remember = (): void => {
    const text = note.trim()
    if (text) {
      homeActions.updateProject(project.id, { memory: [...project.memory, text] })
      setNote('')
    }
  }
  return (
    <>
      <h4>{t('passero.projectPages.memory', 'Memory')}</h4>
      <SettingBlock
        label={t('passero.projectPages.initialGoal', 'Initial goal')}
        aside={
          <span data-hp="cnt">
            {count.format(goal.value.length)} / {count.format(GOAL_MAX)}
          </span>
        }
      >
        <textarea
          data-hp="inp"
          rows={3}
          maxLength={GOAL_MAX}
          {...goal}
          aria-label={t('passero.projectPages.initialGoal', 'Initial goal')}
        />
        <SaveError owner={owner} field="goal" />
      </SettingBlock>
      <SettingBlock
        label={t('passero.projectPages.autoMemory', 'Automatic memory')}
        aside={
          <span className="ml-auto">
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => fillMemoryFromWorkers(project.id)}
            >
              {t('passero.projectPages.memoryFromWorkers', 'Fill memory from all Workers')}
            </Button>
          </span>
        }
      >
        <div data-hp="frow">
          <FileText size={14} />
          <span>{t('passero.projectPages.memoryFile', 'MEMORY.md')}</span>
          {updatedAt !== undefined && (
            <span data-hp="faint" className="ml-auto text-2xs">
              {formatUiRelativeTime(updatedAt - openedAt)}
            </span>
          )}
        </div>
        {project.memory.map((m) => (
          <div key={m} data-hp="memit">
            {m}
          </div>
        ))}
        <SaveError owner={owner} field="memory" />
      </SettingBlock>
      <div data-hp="composer">
        <textarea
          rows={1}
          value={note}
          placeholder={t(
            'passero.projectPages.rememberPlaceholder',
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
        <div data-hp="row">
          <button
            type="button"
            data-hp="send"
            aria-label={t('passero.projectPages.remember', 'Remember')}
            disabled={!note.trim()}
            onClick={remember}
          >
            <ArrowUp size={15} />
          </button>
        </div>
      </div>
    </>
  )
}
