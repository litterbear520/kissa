import { useState } from 'react'
import { Archive, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { ProjectGlyph } from '../glyphs'
import type { Project, RouterConfig } from '../model'
import { homeActions } from '../store'
import { closeHomeDialog } from '../dialog-requests'
import { LaunchRow, SettingBlock, SettingRow, SwitchRow } from './settings-controls'
import { useSettingsStore } from './settings-state'

const INSTRUCTIONS_MAX = 32768
const count = new Intl.NumberFormat('en-US')

export function ProjectGeneral({ project }: { project: Project }): React.JSX.Element {
  const t = useTranslate()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const update = (patch: Partial<Project>): void => homeActions.updateProject(project.id, patch)
  return (
    <>
      <h4>{t('passero.projectPages.general', 'General')}</h4>
      <SettingRow label={t('passero.projectPages.nameAndIcon', 'Name and icon')}>
        <div data-hp="namebox" className="w-[260px]">
          <ProjectGlyph glyph={project.glyph} size="lg" />
          <input
            value={project.name}
            aria-label={t('passero.projectPages.name', 'Name')}
            onChange={(e) => update({ name: e.target.value })}
          />
        </div>
      </SettingRow>
      <SettingBlock
        label={t('passero.projectPages.instructions', 'Instructions')}
        aside={
          <span data-hp="cnt">
            {t('passero.projectPages.instructionsCount', 'AGENTS.md · {{used}} / {{max}}', {
              used: count.format(project.instructions.length),
              max: count.format(INSTRUCTIONS_MAX)
            })}
          </span>
        }
      >
        <textarea
          data-hp="inp"
          rows={6}
          maxLength={INSTRUCTIONS_MAX}
          value={project.instructions}
          aria-label={t('passero.projectPages.instructions', 'Instructions')}
          onChange={(e) => update({ instructions: e.target.value })}
        />
      </SettingBlock>
      <LaunchRow label={t('passero.projectPages.lead', 'Lead')} launch={project.lead} locked />
      <LaunchRow
        label={t('passero.projectPages.workerDefault', 'Worker default')}
        launch={project.worker}
        locked={false}
        onSurface={(surface) => update({ worker: { ...project.worker, surface } })}
      />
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
            homeActions.removeProject(project.id)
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
      <LaunchRow label={t('passero.projectPages.router', 'Router')} launch={router.lead} locked />
    </>
  )
}
