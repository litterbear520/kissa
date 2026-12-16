import fs from 'node:fs'
import path from 'node:path'
import type { Page } from '@stablyai/playwright-test'
import { work } from './home-stubs'

// The prototype's chat-surface sessions (core.js p1.conv, w11, w12), as Claude transcripts the app's
// native chat view reads, the way tests/e2e/agents/session-fixtures do.
type Todo = [string, boolean]
type Turn = { user: string } | { said: string; todos?: Todo[] }

export const CHATS: Record<string, Turn[]> = {
  lead1: [
    {
      said: '你好，这里是 cst-ros 语音评估。你交代的事我开 Worker 去做，做完或要你拿主意时我在这里说。'
    },
    { user: '先把评估跑起来，数据你帮我看看用哪份。另外把失败的录音整理一下。' },
    { said: '好，开了两个 Worker：选评估用哪个数据集、整理失败用例' },
    { said: '报告 v1 写好了：识别率 94.1%，首字延迟 P50 820ms、P95 1.4s，打断成功率 88%。' },
    { user: '再用新的 VAD 参数跑一轮对照' },
    { said: '好，交给一个新的 Worker，跑在 Windows 那台连着板子的电脑上。' }
  ],
  w11: [
    { user: '把评估跑起来，先定用哪份数据。' },
    {
      said: '先列步骤，再一步一步做。',
      todos: [
        ['列出能用的数据', true],
        ['估每份数据跑一遍的时间', true],
        ['等你选数据', false],
        ['跑第一轮', false]
      ]
    }
  ],
  w12: [
    { user: '把第一轮的结果写成报告。' },
    {
      said: '报告写好了：识别率 94.1%，首字延迟 P50 820ms、P95 1.4s，打断成功率 88%。',
      todos: [
        ['汇总三项指标', true],
        ['画延迟分布', true],
        ['写结论和下一步', true]
      ]
    }
  ]
}

function writeTranscript(name: string, sessionId: string): string {
  const start = Date.now() - 60 * 60_000
  const lines = CHATS[name]!.map((turn, i) => {
    const base = {
      sessionId,
      uuid: `${sessionId}-${i}`,
      parentUuid: i ? `${sessionId}-${i - 1}` : null,
      timestamp: new Date(start + i * 60_000).toISOString()
    }
    if ('user' in turn) {
      return {
        ...base,
        type: 'user',
        message: { role: 'user', content: [{ type: 'text', text: turn.user }] }
      }
    }
    const todos = turn.todos?.map(([content, done]) => ({
      content,
      activeForm: content,
      status: done ? 'completed' : 'pending'
    }))
    return {
      ...base,
      type: 'assistant',
      message: {
        role: 'assistant',
        model: 'claude-opus-5-5',
        content: [
          { type: 'text', text: turn.said },
          ...(todos
            ? [
                {
                  type: 'tool_use',
                  id: `${sessionId}-todo-${i}`,
                  name: 'TodoWrite',
                  input: { todos }
                }
              ]
            : [])
        ]
      }
    }
  })
  const file = path.join(work, `${name}-${sessionId}.jsonl`)
  fs.writeFileSync(file, `${lines.map((line) => JSON.stringify(line)).join('\n')}\n`)
  return file
}

/** Shows a stub terminal tab as the native chat of its Claude session, read from the prototype's turns. */
export async function showAsChat(
  page: Page,
  args: { name: string; worktreeId: string; tabId: string }
): Promise<void> {
  const sessionId = `00000000-0000-4000-8000-${String(Object.keys(CHATS).indexOf(args.name) + 10).padStart(12, '0')}`
  const transcriptPath = writeTranscript(args.name, sessionId)
  await page.waitForFunction(
    (tabId) => window.__store!.getState().terminalLayoutsByTabId[tabId]?.root?.type === 'leaf',
    args.tabId
  )
  await page.evaluate(
    async ({ worktreeId, tabId, sessionId, transcriptPath }) => {
      const store = window.__store!
      const state = store.getState()
      const root = state.terminalLayoutsByTabId[tabId]?.root
      const leafId = root?.type === 'leaf' ? root.leafId : ''
      state.setAgentStatus(
        `${tabId}:${leafId}`,
        { state: 'done', prompt: '', agentType: 'claude' },
        'Claude',
        undefined,
        { worktreeId },
        { providerSession: { key: 'session_id', id: sessionId, transcriptPath } }
      )
      const tab = (state.unifiedTabsByWorktree[worktreeId] ?? []).find(
        (t) => t.contentType === 'terminal' && t.entityId === tabId
      )
      if (tab) {
        state.toggleTabViewMode(tab.id)
      }
    },
    { ...args, sessionId, transcriptPath }
  )
}
