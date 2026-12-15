// @vitest-environment happy-dom
import type * as RuntimeRpcCallModule from '@/runtime/rpc/calls/runtime-rpc-call'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CreateTerminalTabCommand } from '../../../../shared/rpc-contract/workspace-layout/workspace-layout-terminal-tab-params'
import { layoutApplyTestTransport } from '@/runtime/workspace-layout/testing/layout-apply-test-transport.test-fixture'
import { makeWorktree } from '@/store/slices/worktrees/worktree.test-fixture'
import {
  drawTabsFromMain,
  type TabsDrawnFromMain
} from '@/store/slices/tabs/tabs-drawn-from-main.test-fixture'

// Main's layout model answers layout commands and terminal creation, and draws its frames back.
vi.mock('@/runtime/rpc/calls/runtime-rpc-call', async (importOriginal) => {
  const { runtimeRpcClientWithLayoutApply } =
    await import('@/runtime/workspace-layout/testing/layout-apply-test-transport.test-fixture')
  const actual = await importOriginal<typeof RuntimeRpcCallModule>()
  const base = runtimeRpcClientWithLayoutApply({
    ...actual,
    callRuntimeRpc: vi.fn().mockResolvedValue({ ok: true })
  })
  async function callRuntimeRpc<TResult>(
    target: Parameters<typeof actual.callRuntimeRpc>[0],
    method: string,
    params?: unknown,
    options?: Parameters<typeof actual.callRuntimeRpc>[3]
  ): Promise<TResult> {
    if (
      target.kind === 'local' &&
      method === 'terminal.create' &&
      typeof params === 'object' &&
      params !== null &&
      'windowTabCreate' in params
    ) {
      const parsed = CreateTerminalTabCommand.parse(params.windowTabCreate)
      const reply = await layoutApplyTestTransport.call({ command: parsed })
      const response = reply.ok
        ? { terminal: { ptyId: 'pty-created' }, frameSeq: reply.frameSeq }
        : { refused: reply.code, frameSeq: reply.frameSeq }
      // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: terminal.create callers expect WindowTabCreateReply.
      return response as TResult
    }
    return base.callRuntimeRpc<TResult>(target, method, params, options)
  }
  return { ...base, callRuntimeRpc }
})
vi.mock('@/runtime/workspace-layout/frames/runtime-layout-client', async (importOriginal) =>
  (
    await import('@/runtime/workspace-layout/testing/layout-apply-test-transport.test-fixture')
  ).runtimeLayoutClientWithTestFrames(await importOriginal())
)

const { useAppStore } = await import('@/store')
const { bottomDockOf, layoutGroupIds } = await import('./bottom-panel-layout')
const { hiddenGroupIdsKey, rememberPanelRatio, useBottomPanelStore } =
  await import('./bottom-panel-store')
const {
  closeBottomPanel,
  openBottomPanel,
  restoreMainArea,
  toggleBottomPanel,
  toggleBottomPanelMaximized
} = await import('./bottom-panel-state')

const WT = 'wt-panel'
const PANELS_KEY = 'passero.bottomPanel.panels'
const RATIO_KEY = 'passero.bottomPanel.ratio'
let main: TabsDrawnFromMain | undefined

beforeEach(async () => {
  localStorage.clear()
  useBottomPanelStore.setState({ panels: {}, ratio: 2 / 3, maximized: null })
  useAppStore.setState({
    activeWorktreeId: WT,
    activeWorkspaceExecutionHostId: 'local',
    getKnownWorktreeById: (id: string) =>
      id === WT ? makeWorktree({ id, repoId: 'repo-1', path: '/repo' }) : undefined
  })
  main = await drawTabsFromMain(useAppStore)
})

afterEach(() => {
  main?.close()
  main = undefined
  const { remoteBrowserPageHandlesByPageId } = useAppStore.getState()
  useAppStore.setState({ ...useAppStore.getInitialState(), remoteBrowserPageHandlesByPageId }, true)
})

/** Each tab group in the layout with its tabs, in layout order. */
function groupsAndTabs(): Record<string, string[]> {
  const state = useAppStore.getState()
  const layout = state.layoutByWorktree[WT]
  return Object.fromEntries(
    (layout ? layoutGroupIds(layout) : []).map((groupId) => [
      groupId,
      state.groupsByWorktree[WT]?.find((group) => group.id === groupId)?.tabOrder ?? []
    ])
  )
}

function dock() {
  return bottomDockOf(
    useAppStore.getState().layoutByWorktree[WT],
    useBottomPanelStore.getState().panels[WT]?.groupIds
  )
}

function hiddenGroupIds(): string[] {
  const key = hiddenGroupIdsKey(WT, dock(), useBottomPanelStore.getState())
  return key ? key.split(' ') : []
}

/** A main area with one terminal, then Ctrl+`: the panel opens below it with its own terminal. */
async function openFirstPanel(): Promise<{ mainGroupId: string; panelGroupId: string }> {
  useAppStore.getState().createTab(WT)
  await main!.settle()
  const mainGroupId = useAppStore.getState().activeGroupIdByWorktree[WT]!
  toggleBottomPanel(WT)
  await main!.settle()
  const panelGroupId = useBottomPanelStore.getState().panels[WT]!.groupIds[0]!
  expect(dock()).toMatchObject({
    main: { type: 'leaf', groupId: mainGroupId },
    panel: { type: 'leaf', groupId: panelGroupId }
  })
  expect(groupsAndTabs()[panelGroupId]).toHaveLength(1)
  return { mainGroupId, panelGroupId }
}

it('keeps every tab group and tab through open, close, maximize and restore, hiding without closing', async () => {
  const { mainGroupId, panelGroupId } = await openFirstPanel()
  const before = groupsAndTabs()
  const steps: [string, () => void, { open: boolean; hidden: string[] }][] = [
    ['close', () => toggleBottomPanel(WT), { open: false, hidden: [panelGroupId] }],
    ['open', () => toggleBottomPanel(WT), { open: true, hidden: [] }],
    ['maximize', () => toggleBottomPanelMaximized(WT), { open: true, hidden: [mainGroupId] }],
    ['close maximized', () => closeBottomPanel(WT), { open: false, hidden: [panelGroupId] }],
    ['open again', () => openBottomPanel(WT), { open: true, hidden: [] }],
    ['maximize', () => toggleBottomPanelMaximized(WT), { open: true, hidden: [mainGroupId] }],
    ['restore', () => toggleBottomPanelMaximized(WT), { open: true, hidden: [] }]
  ]
  for (const [name, act, expected] of steps) {
    act()
    await main!.settle()
    expect({ name, groups: groupsAndTabs() }).toEqual({ name, groups: before })
    expect({ name, dock: dock() }).toMatchObject({
      name,
      dock: { main: { groupId: mainGroupId }, panel: { groupId: panelGroupId } }
    })
    expect({
      name,
      open: useBottomPanelStore.getState().panels[WT]?.open,
      hidden: hiddenGroupIds()
    }).toEqual({ name, ...expected })
  }
})

it('opens a new panel unmaximized after the maximized panel lost its last group', async () => {
  const { panelGroupId } = await openFirstPanel()
  toggleBottomPanelMaximized(WT)
  const panelTab = useAppStore
    .getState()
    .groupsByWorktree[WT]!.find((group) => group.id === panelGroupId)!.activeTabId!
  useAppStore.getState().closeUnifiedTab(panelTab)
  await main!.settle()
  expect(dock()).toBeNull()

  toggleBottomPanel(WT)
  await main!.settle()

  expect(dock()?.panel).not.toEqual({ type: 'leaf', groupId: panelGroupId })
  expect(useBottomPanelStore.getState().maximized).toBeNull()
  expect(hiddenGroupIds()).toEqual([])
})

it('keeps the dragged height and the panel across a restart', async () => {
  const { panelGroupId } = await openFirstPanel()
  rememberPanelRatio(WT, 0.55)
  closeBottomPanel(WT)
  await main!.settle()
  expect(dock()?.ratio).toBe(0.55)
  const savedLayout = useAppStore.getState().layoutByWorktree[WT]

  vi.resetModules()
  const restarted = (await import('./bottom-panel-store')).useBottomPanelStore.getState()

  expect(restarted.ratio).toBe(0.55)
  expect(restarted.panels[WT]).toEqual({ groupIds: [panelGroupId], open: false })
  expect(bottomDockOf(savedLayout, restarted.panels[WT]?.groupIds)?.ratio).toBe(0.55)
})

it('keeps panels another window saved when this window writes its own', async () => {
  await openFirstPanel()
  const otherWindow = { 'wt-other': { groupIds: ['other-panel'], open: true } }
  localStorage.setItem(
    PANELS_KEY,
    JSON.stringify({ ...JSON.parse(localStorage.getItem(PANELS_KEY)!), ...otherWindow })
  )

  closeBottomPanel(WT)

  expect(JSON.parse(localStorage.getItem(PANELS_KEY)!)).toMatchObject(otherWindow)
})

it('ignores a saved height outside the drag range', async () => {
  localStorage.setItem(RATIO_KEY, '0.999')
  vi.resetModules()
  const restarted = (await import('./bottom-panel-store')).useBottomPanelStore.getState()
  expect(restarted.ratio).toBe(2 / 3)
})

it('puts the main area back above a closed panel left as the whole layout, keeping it closed', async () => {
  const { panelGroupId } = await openFirstPanel()
  closeBottomPanel(WT)
  const mainTab = useAppStore
    .getState()
    .unifiedTabsByWorktree[WT]!.find((tab) => tab.groupId !== panelGroupId)!.id
  useAppStore.getState().closeUnifiedTab(mainTab)
  await main!.settle()
  const panelOnly = useAppStore.getState().layoutByWorktree[WT]!
  expect(panelOnly).toEqual({ type: 'leaf', groupId: panelGroupId })

  restoreMainArea(WT, panelOnly)
  await main!.settle()

  const restored = dock()
  expect(restored?.panel).toEqual({ type: 'leaf', groupId: panelGroupId })
  expect(restored?.main?.type).toBe('leaf')
  expect(restored?.ratio).toBe(2 / 3)
  expect(useBottomPanelStore.getState().panels[WT]?.open).toBe(false)
  expect(useAppStore.getState().activeGroupIdByWorktree[WT]).not.toBe(panelGroupId)
  expect(groupsAndTabs()[panelGroupId]).toHaveLength(1)
})
