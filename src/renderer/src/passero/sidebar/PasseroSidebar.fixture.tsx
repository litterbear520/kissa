// The whole left sidebar with the Router/Projects prototype's data, to set beside its screenshots 01, 15, 18, 19 and 20.
import React from 'react'
import { defineFixture } from '@/component-fixtures/component-fixture'
import { stubBots } from '@/component-fixtures/fixture-bots'
import { useAppStore } from '@/store'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { makeFolderWorkspace } from '@/store/folder-workspaces/folder-workspace.test-fixture'
import type { AppState } from '@/store/types'
import Sidebar from '@/components/sidebar'
import WorktreeCard from '@/components/sidebar/workspace-card/surface/WorktreeCard'
import { EditSidebarDialog } from './EditSidebarDialog'
import { ConfirmationDialogProvider } from '@/components/dismiss/confirmation/confirmation-dialog'
import type { Bot } from '../../../../shared/bot-types'
import { mascotAvatar, type BotMascotId } from '../../../../shared/bot-avatar'
import type { AgentStatusEntry } from '../../../../shared/agent-status/contracts/agent-status-types'
import type { Repo } from '../../../../shared/repository/repo-types'
import type { Tab } from '../../../../shared/workspace-layout/tab-groups/tab-types'
import type { TerminalTab } from '../../../../shared/workspace-layout/terminal-tab-types'
import type { Worktree } from '../../../../shared/worktree/types'
import { loadPrototypeSeed } from '@/passero/projects/fixtures/prototype-seed'
import { useHomeStore } from '@/passero/projects/store'
import { setProjectTree } from './sidebar-prefs'

const MINUTE = 60_000
const NONE: Worktree[] = []
const NOW = Date.now()
const WIDTH = 280
const HEIGHT = 788

function bot(id: string, name: string, mascot: BotMascotId, order: number): Bot {
  return {
    id,
    name,
    hostId: 'local',
    folder: id,
    folderWorkspaceId: `fw-${id}`,
    agent: 'claude',
    avatar: mascotAvatar(mascot),
    paused: false,
    notifications: { needsPermission: true, taskComplete: true, couldNotFinish: true },
    members: [],
    slack: null,
    linear: null,
    github: null,
    chatSessionId: `chat-${id}`,
    sidebarOrder: order,
    createdAt: 1,
    updatedAt: 1
  }
}

const BOTS = [
  bot('chocola', '巧克力', 'K2', 0),
  bot('vanilla', '香草', 'H1', 1),
  bot('strawberry', '草莓', 'F1', 2)
]

type Session = {
  title: string
  agent: 'claude' | 'codex'
  state: AgentStatusEntry['state']
  minutesAgo: number
  // The prototype Worker this session runs, so the row shows its Project mark and item status.
  item?: string
}
type Workspace = { id: string; name: string; main?: boolean; sessions: Session[] }
type RepoSeed = { name: string; workspaces: Workspace[] }

const REPOS: RepoSeed[] = [
  {
    name: 'super-agent',
    workspaces: [{ id: 'sa-main', name: 'super-agent', main: true, sessions: [] }]
  },
  {
    name: 'passero',
    workspaces: [
      {
        id: 'ps-main',
        name: 'passero',
        main: true,
        sessions: [
          {
            title: '发不发布 1.4.312-passero.1',
            agent: 'codex',
            state: 'blocked',
            minutesAgo: 25,
            item: 'w21'
          },
          { title: '截图页记下发布', agent: 'claude', state: 'done', minutesAgo: 40 }
        ]
      },
      {
        id: 'ps-win',
        name: 'passero-win',
        sessions: [
          {
            title: '修 Windows 打包签名',
            agent: 'codex',
            state: 'working',
            minutesAgo: 3,
            item: 'w22'
          }
        ]
      }
    ]
  },
  {
    name: 'cst-ros',
    workspaces: [
      {
        id: 'cr-main',
        name: 'cst-ros',
        main: true,
        sessions: [
          { title: '整理失败用例', agent: 'codex', state: 'working', minutesAgo: 2, item: 'w14' }
        ]
      }
    ]
  },
  {
    name: 'littlebear-api',
    workspaces: [
      {
        id: 'lb-main',
        name: 'littlebear-api',
        main: true,
        sessions: [
          { title: '查今天的充值', agent: 'claude', state: 'working', minutesAgo: 4 },
          { title: '小熊API 每日小结', agent: 'claude', state: 'done', minutesAgo: 70 }
        ]
      }
    ]
  },
  {
    name: 'Blog',
    workspaces: [
      {
        id: 'bl-main',
        name: 'main',
        main: true,
        sessions: [{ title: '改博客错字', agent: 'claude', state: 'done', minutesAgo: 18 }]
      }
    ]
  }
]

function repoOf(seed: RepoSeed, index: number): Repo {
  return {
    id: `repo-${seed.name}`,
    path: `/home/me/workspace/${seed.name}`,
    displayName: seed.name,
    badgeColor: '#737373',
    addedAt: index
  }
}

function worktreeOf(repo: Repo, ws: Workspace, order: number): Worktree {
  return {
    id: ws.id,
    repoId: repo.id,
    path: ws.main ? repo.path : `${repo.path}/.worktrees/${ws.name}`,
    displayName: ws.name,
    branch: ws.main ? 'main' : `ui/${ws.name}`,
    head: 'abc123',
    isBare: false,
    isMainWorktree: ws.main === true,
    comment: '',
    linkedIssue: null,
    linkedPR: null,
    linkedLinearIssue: null,
    isArchived: false,
    isUnread: false,
    isPinned: false,
    sortOrder: order,
    lastActivityAt: NOW - order * MINUTE
  }
}

/** Repositories, their workspaces and one terminal tab per session with its agent's status. */
function seedRepos(): Partial<AppState> {
  const repos = REPOS.map(repoOf)
  const worktreesByRepo: Record<string, Worktree[]> = {}
  const unifiedTabsByWorktree: Record<string, Tab[]> = {}
  const tabsByWorktree: Record<string, TerminalTab[]> = {}
  const statuses: [string, AgentStatusEntry][] = []
  const acknowledged: Record<string, number> = {}
  const ptyIdsByTabId: Record<string, string[]> = {}
  const tabOfItem: Record<string, string> = {}
  REPOS.forEach((seed, r) => {
    const repo = repos[r]!
    worktreesByRepo[repo.id] = seed.workspaces.map((ws, w) => worktreeOf(repo, ws, r * 10 + w))
    for (const ws of seed.workspaces) {
      unifiedTabsByWorktree[ws.id] = ws.sessions.map((s, i) => ({
        id: `${ws.id}-tab-${i}`,
        entityId: `${ws.id}-tab-${i}`,
        groupId: `${ws.id}-group`,
        worktreeId: ws.id,
        contentType: 'terminal',
        label: s.agent,
        customLabel: null,
        color: null,
        sortOrder: i,
        createdAt: NOW - 60 * MINUTE,
        lastFocusedAt: NOW - s.minutesAgo * MINUTE
      }))
      tabsByWorktree[ws.id] = ws.sessions.map((s, i) => {
        const tabId = `${ws.id}-tab-${i}`
        const paneKey = `${tabId}:00000000-0000-4000-8000-00000000000${i}`
        statuses.push([
          paneKey,
          {
            state: s.state,
            prompt: s.title,
            updatedAt: NOW,
            stateStartedAt: NOW - s.minutesAgo * MINUTE,
            agentType: s.agent,
            paneKey,
            tabId,
            worktreeId: ws.id,
            stateHistory: []
          }
        ])
        acknowledged[paneKey] = NOW
        ptyIdsByTabId[tabId] = [`pty-${tabId}`]
        if (s.item) {
          tabOfItem[s.item] = tabId
        }
        return {
          id: tabId,
          ptyId: `pty-${tabId}`,
          worktreeId: ws.id,
          title: s.agent,
          customTitle: null,
          color: null,
          sortOrder: i,
          createdAt: NOW - 60 * MINUTE
        }
      })
    }
  })
  linkItems(tabOfItem)
  const state = useAppStore.getState()
  return {
    repos,
    worktreesByRepo,
    unifiedTabsByWorktree,
    tabsByWorktree,
    ptyIdsByTabId,
    agentStatusByPaneKey: state.agentStatusByPaneKey.replace(statuses),
    acknowledgedAgentsByPaneKey: acknowledged,
    agentStatusEpoch: state.agentStatusEpoch + 1
  }
}

function linkItems(tabOfItem: Record<string, string>): void {
  useHomeStore.setState((s) => ({
    items: Object.fromEntries(
      Object.entries(s.items).map(([id, item]) => [
        id,
        tabOfItem[id]
          ? { ...item, session: { worktreeId: '', tabId: tabOfItem[id]!, hostId: null } }
          : item
      ])
    )
  }))
}

function seed({
  tree = false,
  collapsed = []
}: { tree?: boolean; collapsed?: string[] } = {}): void {
  stubBots(BOTS)
  loadPrototypeSeed(NOW)
  setProjectTree(tree)
  const repoState = seedRepos()
  useAppStore.setState((state) => ({
    ...repoState,
    sidebarOpen: true,
    sidebarWidth: WIDTH,
    startupWorktreeRefreshCompleted: true,
    sidebarBotsHeight: 200,
    folderWorkspaces: BOTS.map((owner) =>
      makeFolderWorkspace({
        id: owner.folderWorkspaceId,
        projectGroupId: 'bots',
        name: owner.name,
        folderPath: `/home/me/.orca/bots/${owner.folder}`
      })
    ),
    groupBy: 'repo',
    agentActivityDisplayMode: 'compact',
    collapsedGroups: new Set(collapsed),
    settings: state.settings
      ? {
          ...state.settings,
          showTasksButton: false,
          showAutomationsButton: false,
          showMobileButton: false,
          passeroWorktreeCardLine: true
        }
      : state.settings
  }))
}

function Frame(): React.JSX.Element {
  const offset = React.useRef(0)
  const anchor = React.useRef(null)
  return (
    <ConfirmationDialogProvider>
      <div className="flex bg-worktree-sidebar" style={{ width: WIDTH, height: HEIGHT }}>
        <Sidebar worktreeScrollOffsetRef={offset} worktreeScrollAnchorRef={anchor} />
      </div>
    </ConfirmationDialogProvider>
  )
}

/** Screenshot 01: the Router selected, Projects, Bots and the repositories folded. */
export const routerItems = defineFixture({
  width: WIDTH,
  setup: () =>
    seed({
      collapsed: [
        'project:repo:repo-super-agent',
        'project:repo:repo-passero',
        'project:repo:repo-cst-ros'
      ]
    }),
  render: () => <Frame />
})

/** Screenshot 20: two repositories open, each workspace one line with its sessions under it. */
export const reposOpen = defineFixture({
  width: WIDTH,
  setup: () =>
    seed({
      collapsed: [
        'project:repo:repo-super-agent',
        'project:repo:repo-littlebear-api',
        'project:repo:repo-Blog'
      ]
    }),
  render: () => <Frame />
})

/** Screenshot 19: Workers listed under each Project. */
export const projectTree = defineFixture({
  width: WIDTH,
  setup: () => seed({ tree: true }),
  render: () => <Frame />
})

/** Screenshot 18: the More menu open. */
export const moreMenu = defineFixture({
  width: WIDTH,
  setup: () => seed(),
  render: () => <Frame />,
  interact: async (frame) => {
    const more = frame.ownerDocument.querySelector<HTMLElement>('[data-passero-more-row]')
    more?.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'mouse' })
    )
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
})

/** Screenshot 15: a Project row's ⋯ menu open. */
export const projectMenu = defineFixture({
  width: WIDTH,
  setup: () => seed(),
  render: () => <Frame />,
  interact: async (frame) => {
    const more = frame.ownerDocument.querySelector<HTMLElement>('[data-passero-row-more]')
    more?.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, button: 0, pointerType: 'mouse' })
    )
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
})

function LineCards(): React.JSX.Element {
  const repo = useAppStoreKey('repos', (repos) => repos.find((r) => r.id === 'repo-passero'))
  const worktrees = useAppStoreKey('worktreesByRepo', (byRepo) => byRepo['repo-passero'] ?? NONE)
  return (
    <ConfirmationDialogProvider>
      <div className="flex flex-col bg-worktree-sidebar py-1.5" style={{ width: WIDTH }}>
        {worktrees.map((worktree, index) => (
          <WorktreeCard
            key={worktree.id}
            worktree={{ ...worktree, comment: index === 0 ? '发布前在 Mac 上跑 golden 截图' : '' }}
            repo={repo}
            isActive={false}
            hostContextLabel={index === 0 ? 'KVM' : 'Windows'}
            contentIndent={20}
            flushSurface
            nativeDragEnabled={false}
          />
        ))}
      </div>
    </ConfirmationDialogProvider>
  )
}

/** Line rows with their host tags, as the list draws them when workspaces live on several hosts. */
export const lineCards = defineFixture({
  width: WIDTH,
  setup: () => seed(),
  render: () => <LineCards />
})

/** The details hover card on a line row: everything the old card showed besides the name. */
export const lineCardHover = defineFixture({
  width: 640,
  setup: () => seed(),
  render: () => <LineCards />,
  interact: async (frame) => {
    // Focus opens the hover card as a pointer does; synthetic pointer events do not.
    frame.ownerDocument
      .querySelector<HTMLElement>(
        '[data-worktree-card-hover-trigger] [data-worktree-title-inline-rename]'
      )
      ?.focus()
    await new Promise((resolve) => setTimeout(resolve, 600))
  }
})

/** Edit sidebar…: Router, New session and Search fixed; Tasks, Automations and Orca Mobile in More. */
export const editSidebar = defineFixture({
  width: 420,
  setup: () => seed(),
  render: () => <EditSidebarDialog onClose={() => {}} />
})
