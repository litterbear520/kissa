import React from 'react'
import { AgentTypeIcon } from '@/components/agent/icons/agent-type-icon'
import { useTranslate } from '@/i18n/use-translate'
import { useShallow } from '@/store/shallow'
import { ItemStatusIcon } from '@/passero/projects/glyphs'
import { projectKey, type Project } from '@/passero/projects/model'
import { groupItems, useHomeStore, workersOf } from '@/passero/projects/store'
import { goHome, openWorkerTab } from '@/passero/projects/navigation'

/** Tree mode: a Project's open Workers under its row (decide, review, run), then how many are resolved. */
export function ProjectWorkerTree({ project }: { project: Project }): React.JSX.Element {
  const t = useTranslate()
  const owner = projectKey(project.id)
  const items = useHomeStore(useShallow((s) => workersOf(s, owner)))
  const openId = useHomeStore((s) =>
    s.route?.kind === 'project' && s.route.id === project.id ? s.activeTab[owner] : undefined
  )
  const groups = groupItems(items)
  const open = [...groups.decide, ...groups.review, ...groups.run]
  return (
    <>
      {open.map((item) => (
        <button
          key={item.id}
          type="button"
          data-passero-tree-row=""
          aria-current={openId === item.id ? 'page' : undefined}
          onClick={() => openWorkerTab(item.id)}
        >
          <ItemStatusIcon status={item.status} />
          <AgentTypeIcon agentType={item.agent} size={13} />
          <span className="min-w-0 flex-1 truncate">{item.title}</span>
        </button>
      ))}
      {groups.done.length > 0 ? (
        <button
          type="button"
          data-passero-tree-row=""
          data-resolved=""
          onClick={() => goHome({ kind: 'project', id: project.id })}
        >
          <ItemStatusIcon status="done" />
          <span className="min-w-0 flex-1 truncate">
            {t('passero.sidebar.resolvedCount', '{{count}} resolved', {
              count: groups.done.length
            })}
          </span>
        </button>
      ) : null}
    </>
  )
}
