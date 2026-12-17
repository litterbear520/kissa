import { useState } from 'react'
import { ArrowUp, ExternalLink, FileText } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { formatUiRelativeTime } from '@/i18n/relative-time-format'
import { projectKey, type Project } from '../model'
import { homeActions } from '../store'
import {
  SaveError,
  SettingBlock,
  SettingRow,
  formatKb,
  useCommitOnBlur
} from './settings-controls'
import { useSettingsStore } from './settings-state'
import { fillMemoryFromWorkers, openHomePath } from '../backend/home-actions'

const GOAL_MAX = 8000
const count = new Intl.NumberFormat('en-US')

export function RouterMemory(): React.JSX.Element {
  const t = useTranslate()
  const facts = useSettingsStore((s) => s.router)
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
