import type { LaunchConfig, Project, ProjectFile, ProjectGlyph, Surface } from '../model'

export type NewProjectDraft = {
  name: string
  goal: string
  repos: string[]
  glyph: ProjectGlyph
  agent: string
  surface: Surface
  /** Null follows the Lead's agent and surface. */
  worker: LaunchConfig | null
  files: ProjectFile[]
}

function launch(agent: string, effort: string, surface: Surface): LaunchConfig {
  return { agent, model: null, effort, surface }
}

export function workerOf(
  draft: Pick<NewProjectDraft, 'agent' | 'surface' | 'worker'>
): LaunchConfig {
  return draft.worker ?? launch(draft.agent, 'high', draft.surface)
}

export function buildProject(draft: NewProjectDraft, id: string, ciName: string | null): Project {
  return {
    id,
    name: draft.name.trim(),
    glyph: draft.glyph,
    goal: draft.goal.trim(),
    instructions: '',
    repos: [...draft.repos],
    hosts: ['kvm'],
    lead: launch(draft.agent, 'medium', draft.surface),
    leadSession: null,
    worker: workerOf(draft),
    automations: [],
    subscriptions: ciName ? [{ source: 'github', name: ciName, enabled: false }] : [],
    memory: [],
    files: [...draft.files],
    pinned: true,
    archived: false,
    unread: false
  }
}

export function fileOf(name: string): ProjectFile {
  const dot = name.lastIndexOf('.')
  return { name, kind: dot > 0 ? name.slice(dot + 1).toLowerCase() : '' }
}
