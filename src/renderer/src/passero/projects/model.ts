import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'

export type Surface = 'chat' | 'terminal'

export type LaunchConfig = {
  agent: string
  model: string | null
  effort: string | null
  surface: Surface
}

export type GlyphIcon = 'wave' | 'bird' | 'rocket' | 'star' | 'layers' | 'feather' | 'coin' | 'box'

export type ProjectGlyph = { icon: GlyphIcon; color: string }

export type Automation = {
  icon: string
  name: string
  schedule: string
  enabled: boolean
  lastRun?: number
}

export type Subscription = { source: string; name: string; enabled: boolean }

export type ProjectFile = { name: string; kind: string; title?: string; updatedAt?: number }

export type ChatRef = { source: string; name: string; updatedAt: number }

export type Connector = { source: string; name: string; detail: string | null; connected: boolean }

export type SessionRef = {
  worktreeId: string
  tabId: string | null
  hostId: ExecutionHostId | null
  /** The pane inside `tabId` when a split holds several sessions. */
  paneKey?: string | null
  /** A chat session, found by its session id when its tab id is not known. */
  chatSessionId?: string | null
}

/** The session runs somewhere a page can open: a tab, a pane or a chat. */
export function sessionRuns(ref: SessionRef | null | undefined): boolean {
  return Boolean(ref && (ref.tabId || ref.paneKey || ref.chatSessionId))
}

export type Project = {
  id: string
  name: string
  glyph: ProjectGlyph
  goal: string
  instructions: string
  repos: string[]
  hosts: string[]
  lead: LaunchConfig
  leadSession: SessionRef | null
  worker: LaunchConfig
  automations: Automation[]
  subscriptions: Subscription[]
  memory: string[]
  files: ProjectFile[]
  mcpServers?: string[]
  views?: string[]
  pinned: boolean
  archived: boolean
  unread: boolean
}

export type OwnerKey = 'router' | `project:${string}`

export type ItemStatus = 'decide' | 'review' | 'run' | 'done'

export const ITEM_GROUPS: readonly ItemStatus[] = ['decide', 'review', 'run', 'done']

export type AskOption = {
  label: string
  detail?: string
  pros: string[]
  cons: string[]
  warnings: string[]
}

export type Ask = {
  /** The question message's id, so a second question from the same Worker is a new card. */
  id?: string
  question: string
  context?: string
  options: AskOption[]
  recommended: number | null
  picked: number | 'own' | null
  ownAnswer?: string
}

export type TodoStep = { text: string; done: boolean }

export type WorkerMessage = { kind: 'user'; text: string } | { kind: 'agent'; text: string }

export type WorkItem = {
  id: string
  owner: OwnerKey
  kind: 'worker' | 'router-ask'
  title: string
  summary: string
  origin: string
  status: ItemStatus
  updatedAt: number
  unread: boolean
  repo: string | null
  host: string
  agent: string
  model: string | null
  effort: string | null
  surface: Surface
  todo: TodoStep[]
  messages: WorkerMessage[]
  ask: Ask | null
  file: ProjectFile | null
  session: SessionRef | null
}

export type ConversationEntry =
  | { kind: 'day'; text: string }
  | { kind: 'user'; text: string; source?: string; host?: string }
  | {
      kind: 'agent'
      text: string
      workerRef?: string
      projectRef?: string
      workerList?: string[]
      file?: ProjectFile
    }
  | { kind: 'card'; workerId: string }

export type RouterConfig = {
  lead: LaunchConfig
  session: SessionRef | null
  channels: string[]
  automations: Automation[]
  views: string[]
  chats: ChatRef[]
  connectors: Connector[]
  instructionsFile: string
  role: string
  memoryFiles: number
  files: ProjectFile[]
}

export function projectKey(id: string): OwnerKey {
  return `project:${id}`
}

export function projectIdOf(key: OwnerKey): string | null {
  return key === 'router' ? null : key.slice('project:'.length)
}

export function needsUser(item: WorkItem): boolean {
  return item.status === 'decide' || item.status === 'review'
}

export function openAsk(item: WorkItem): boolean {
  return item.status === 'decide' && item.ask !== null && item.ask.picked === null
}
