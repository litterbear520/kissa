import { useState } from 'react'
import { Archive, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { ProjectGlyph } from '../glyphs'
import type { Project, RouterConfig } from '../model'
import { homeActions } from '../store'
import { closeHomeDialog } from '../dialog-requests'
import { LaunchRow, P, SettingBlock, SettingRow, SwitchRow } from './settings-controls'
import { useSettingsStore } from './settings-state'

const INSTRUCTIONS_MAX = 32768
const count = new Intl.NumberFormat('en-US')

export function ProjectGeneral({ project }: { project: Project }): React.JSX.Element {
  const t = useTranslate()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const update = (patch: Partial<Project>): void => homeActions.updateProject(project.id, patch)
  return (
    <>
      <h4>{t(`${P}.general`, 'General')}</h4>
      <SettingRow label={t(`${P}.nameAndIcon`, 'Name and icon')}>
        <div className="hp-namebox w-[260px]">
          <ProjectGlyph glyph={project.glyph} size="lg" />
          <input
            value={project.name}
            aria-label={t(`${P}.name`, 'Name')}
            onChange={(e) => update({ name: e.target.value })}
          />
        </div>
      </SettingRow>
      <SettingBlock
        label={t(`${P}.instructions`, 'Instructions')}
        aside={
          <span className="hp-cnt">
            AGENTS.md · {count.format(project.instructions.length)} /{' '}
            {count.format(INSTRUCTIONS_MAX)}
          </span>
        }
      >
        <textarea
          className="hp-inp"
          rows={6}
          maxLength={INSTRUCTIONS_MAX}
          value={project.instructions}
          aria-label={t(`${P}.instructions`, 'Instructions')}
          onChange={(e) => update({ instructions: e.target.value })}
        />
      </SettingBlock>
      <LaunchRow label="Lead" launch={project.lead} locked />
      <LaunchRow
        label={t(`${P}.workerDefault`, 'Worker default')}
        launch={project.worker}
        locked={false}
        onSurface={(surface) => update({ worker: { ...project.worker, surface } })}
      />
      <SwitchRow
        owner={`project:${project.id}`}
        name="resumeAfterLimit"
        label={t(`${P}.resumeAfterLimit`, 'Continue automatically after the usage limit resets')}
      />
      <SettingRow label={t(`${P}.archiveProject`, 'Archive Project')}>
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
          {t(`${P}.archive`, 'Archive')}
        </Button>
      </SettingRow>
      <SettingRow label={t(`${P}.deleteProject`, 'Delete Project')} danger>
        {confirmDelete && (
          <Button type="button" variant="ghost" size="xs" onClick={() => setConfirmDelete(false)}>
            {t(`${P}.cancel`, 'Cancel')}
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
          {confirmDelete ? t(`${P}.confirmDelete`, 'Delete for good') : t(`${P}.delete`, 'Delete')}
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
      <h4>{t(`${P}.general`, 'General')}</h4>
      {facts && (
        <>
          <SettingRow label="Role">
            <input
              className="hp-inp"
              style={{ width: 200 }}
              value={facts.role}
              aria-label="Role"
              onChange={(e) => edit({ role: e.target.value })}
            />
          </SettingRow>
          <SettingBlock
            label={t(`${P}.instructions`, 'Instructions')}
            aside={<span className="hp-cnt">{facts.instructionsFile}</span>}
          >
            <textarea
              className="hp-inp"
              rows={5}
              value={facts.instructions}
              aria-label={t(`${P}.instructions`, 'Instructions')}
              onChange={(e) => edit({ instructions: e.target.value })}
            />
          </SettingBlock>
        </>
      )}
      <LaunchRow label="Router" launch={router.lead} locked />
    </>
  )
}
