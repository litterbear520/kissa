// The data the Router/Projects prototype (super-agent docs/html/passero-home-1216) shows, so screenshots of the real
// app and of the prototype show the same things. Only the UI check loads it.
import type { ConversationEntry, Project, RouterConfig, WorkItem } from './model'
import { useHomeStore } from './store'
import { prototypeConversations } from './prototype-seed-conversations'
import { prototypeItems } from './prototype-seed-items'
import { loadPrototypeSettingsSeed } from './pages/prototype-settings-seed'

export function prototypeSeed(now = Date.now()): {
  router: RouterConfig
  projects: Project[]
  items: WorkItem[]
  conversations: Record<string, ConversationEntry[]>
} {
  const p1: Project = {
    id: 'p1',
    name: 'cst-ros 语音评估',
    glyph: { icon: 'wave', color: '#4fb67a' },
    goal: '给语音链路做一次可重复的评估：识别准确率、首字延迟、打断成功率，出一份报告和回归脚本。',
    instructions:
      '在 cst-ros 仓库里工作，评估脚本放 tools/eval/。\n板子上的测试只能一件一件跑。\n缺数据或访问不到板子时，第一句就说清缺什么，然后停下，不要模拟。\n改动 cst_audio 之前先问我。',
    repos: ['cst-ros'],
    hosts: ['kvm', 'win'],
    lead: { agent: 'claude', model: 'Opus 5.5', effort: 'medium', surface: 'chat' },
    leadSession: null,
    worker: { agent: 'claude', model: 'Opus 5.5', effort: 'high', surface: 'chat' },
    automations: [{ icon: 'clock', name: '回归对照', schedule: '每周一 10:00', enabled: true }],
    subscriptions: [
      { source: 'github', name: 'cst-ros 默认分支的 CI', enabled: true },
      { source: 'qq', name: '群里提到“语音”的消息', enabled: false }
    ],
    memory: ['板子一次只跑一件测试', 'AISHELL-3 要先转 16k', '首字延迟以第一个音频包为准'],
    files: [
      { name: '评估报告-v1.md', kind: 'md' },
      { name: '录音清单.csv', kind: 'csv' }
    ],
    pinned: true,
    archived: false,
    unread: false
  }
  const p2: Project = {
    id: 'p2',
    name: 'Passero 开发',
    glyph: { icon: 'bird', color: '#3fb6a8' },
    goal: '把 Orca 的 fork 做成我们自己的产品：每天跟上游，界面改版，把 Router 和 Projects 做进去。',
    instructions:
      '每天合并上游 Orca，不 rebase。\n我们自己的代码放 passero/，改上游文件只留接入点。\n原有功能一个不减；删入口前先问我。\n发布前先在 Mac 上跑 golden 截图。',
    repos: ['passero', 'super-agent'],
    hosts: ['kvm', 'mac', 'win'],
    lead: { agent: 'claude', model: 'Opus 5.5', effort: 'medium', surface: 'terminal' },
    leadSession: null,
    worker: { agent: 'codex', model: 'gpt-6.3-astra', effort: 'high', surface: 'terminal' },
    automations: [{ icon: 'refresh', name: '合并上游', schedule: '每天 08:00', enabled: true }],
    subscriptions: [
      { source: 'github', name: 'passero 默认分支的 CI', enabled: true },
      { source: 'github', name: 'passero 的 PR 评论', enabled: true }
    ],
    memory: [
      '发布前跑 golden 截图',
      'Mac 上先切 Electron 原生模块',
      'ci-passero 只跑 passero-tests.mjs'
    ],
    files: [
      { name: '改版截图页.html', kind: 'html' },
      { name: 'upstream.json', kind: 'json' }
    ],
    pinned: true,
    archived: false,
    unread: true
  }

  const items = prototypeItems(now)

  const router: RouterConfig = {
    lead: { agent: 'claude', model: 'Opus 5.5', effort: 'medium', surface: 'terminal' },
    session: null,
    channels: ['qq', 'discord'],
    automations: [
      { icon: 'moon', name: '整理记忆', schedule: '每天 03:00', enabled: true },
      { icon: 'eye', name: 'Watchdog 巡视', schedule: '每小时', enabled: true },
      { icon: 'chart', name: '开发日报', schedule: '每天 19:00', enabled: true },
      { icon: 'clock', name: '小熊API 每日小结', schedule: '每天 09:00', enabled: true }
    ],
    views: ['report']
  }

  return { router, projects: [p1, p2], items, conversations: prototypeConversations() }
}

export function loadPrototypeSeed(now = Date.now()): void {
  const seed = prototypeSeed(now)
  const workers: Record<string, string[]> = { router: [], 'project:p1': [], 'project:p2': [] }
  for (const it of seed.items) {
    workers[it.owner].push(it.id)
  }
  useHomeStore.setState({
    router: seed.router,
    projects: seed.projects,
    items: Object.fromEntries(seed.items.map((i) => [i.id, i])),
    workers,
    conversations: seed.conversations,
    route: { kind: 'router' }
  })
  loadPrototypeSettingsSeed(now)
}
