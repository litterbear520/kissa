import { useState } from 'react'
import { Archive, Sparkles, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { ProjectGlyph } from '../glyphs'
import { projectKey, type Project, type RouterConfig } from '../model'
import { homeActions } from '../store'
import { closeHomeDialog } from '../dialog-requests'
import { organizeSharedSkills } from '../backend/home-setup'
import {
  LaunchRow,
  SaveError,
  SettingBlock,
  SettingRow,
  SwitchRow,
  useCommitOnBlur
} from './settings-controls'
import { useSettingsStore } from './settings-state'

const INSTRUCTIONS_MAX = 32768
const count = new Intl.NumberFormat('en-US')

export function ProjectGeneral({ project }: { project: Project }): React.JSX.Element {
  const t = useTranslate()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const update = (patch: Partial<Project>): void => homeActions.updateProject(project.id, patch)
  const owner = projectKey(project.id)
  const worktreeId = project.leadSession?.worktreeId ?? null
  const name = useCommitOnBlur<HTMLInputElement>(project.name, (next) => {
    if (next.trim()) {
      update({ name: next.trim() })
    }
  })
  const instructions = useCommitOnBlur<HTMLTextAreaElement>(project.instructions, (next) =>
    update({ instructions: next })
  )
  return (
    <>
      <h4>{t('passero.projectPages.general', 'General')}</h4>
      <SettingRow label={t('passero.projectPages.nameAndIcon', 'Name and icon')}>
        <div data-hp="namebox" className="w-[260px]">
          <ProjectGlyph glyph={project.glyph} size="lg" />
          <input
            {...name}
            aria-label={t('passero.projectPages.name', 'Name')}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                e.currentTarget.blur()
              }
            }}
          />
        </div>
      </SettingRow>
      <SaveError owner={owner} field="name" />
      <SettingBlock
        label={t('passero.projectPages.instructions', 'Instructions')}
        aside={
          <span data-hp="cnt">
            {t('passero.projectPages.instructionsCount', 'AGENTS.md · {{used}} / {{max}}', {
              used: count.format(instructions.value.length),
              max: count.format(INSTRUCTIONS_MAX)
            })}
          </span>
        }
      >
        <textarea
          data-hp="inp"
          rows={6}
          maxLength={INSTRUCTIONS_MAX}
          {...instructions}
          aria-label={t('passero.projectPages.instructions', 'Instructions')}
        />
        <SaveError owner={owner} field="instructions" />
      </SettingBlock>
      <LaunchRow
        label={t('passero.projectPages.lead', 'Lead')}
        launch={project.lead}
        worktreeId={worktreeId}
        locked
        onLaunch={(lead) => update({ lead })}
      />
      <SaveError owner={owner} field="lead" />
      <LaunchRow
        label={t('passero.projectPages.workerDefault', 'Worker default')}
        launch={project.worker}
        worktreeId={worktreeId}
        locked={false}
        onLaunch={(worker) => update({ worker })}
        onSurface={(surface) => update({ worker: { ...project.worker, surface } })}
      />
      <SaveError owner={owner} field="worker" />
      <SwitchRow
        owner={`project:${project.id}`}
        name="resumeAfterLimit"
        label={t(
          'passero.projectPages.resumeAfterLimit',
          'Continue automatically after the usage limit resets'
        )}
      />
      <SettingRow label={t('passero.projectPages.archiveProject', 'Archive Project')}>
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={() => {
            homeActions.setArchived(project.id, true)
            closeHomeDialog()
          }}
        >
          <Archive />
          {t('passero.projectPages.archive', 'Archive')}
        </Button>
      </SettingRow>
      <SettingRow label={t('passero.projectPages.deleteProject', 'Delete Project')} danger>
        {confirmDelete && (
          <Button type="button" variant="ghost" size="xs" onClick={() => setConfirmDelete(false)}>
            {t('passero.projectPages.cancel', 'Cancel')}
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          size="xs"
          data-hp-danger=""
          onClick={() => {
            if (!confirmDelete) {
              setConfirmDelete(true)
              return
            }
            homeActions.requestDelete(project.id)
            closeHomeDialog()
          }}
        >
          <Trash2 />
          {confirmDelete
            ? t('passero.projectPages.confirmDelete', 'Delete for good')
            : t('passero.projectPages.delete', 'Delete')}
        </Button>
      </SettingRow>
    </>
  )
}

export function RouterGeneral({ router }: { router: RouterConfig }): React.JSX.Element {
  const t = useTranslate()
  const facts = useSettingsStore((s) => s.router)
  const edit = (patch: { role?: string; instructions?: string }): void =>
    useSettingsStore.setState((s) => (s.router ? { router: { ...s.router, ...patch } } : {}))
  return (
    <>
      <h4>{t('passero.projectPages.general', 'General')}</h4>
      {facts && (
        <>
          <SettingRow label={t('passero.projectPages.role', 'Role')}>
            <input
              data-hp="inp"
              style={{ width: 200 }}
              value={facts.role}
              aria-label={t('passero.projectPages.role', 'Role')}
              onChange={(e) => edit({ role: e.target.value })}
            />
          </SettingRow>
          <SettingBlock
            label={t('passero.projectPages.instructions', 'Instructions')}
            aside={<span data-hp="cnt">{facts.instructionsFile}</span>}
          >
            <textarea
              data-hp="inp"
              rows={5}
              value={facts.instructions}
              aria-label={t('passero.projectPages.instructions', 'Instructions')}
              onChange={(e) => edit({ instructions: e.target.value })}
            />
          </SettingBlock>
        </>
      )}
      <LaunchRow
        label={t('passero.projectPages.router', 'Router')}
        launch={router.lead}
        worktreeId={router.session?.worktreeId ?? null}
        locked
        onLaunch={(lead) => homeActions.updateRouter({ lead })}
      />
      <SaveError owner="router" field="lead" />
      <SettingRow label={t('passero.projectPages.organizeSkills', 'Organize shared skills')}>
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={() => {
            closeHomeDialog()
            void organizeSharedSkills().catch((error: unknown) =>
              console.warn('[passero] shared skills session not started:', error)
            )
          }}
        >
          <Sparkles />
          {t('passero.projectPages.start', 'Start')}
        </Button>
      </SettingRow>
    </>
  )
}
