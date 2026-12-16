// The data the Router/Projects prototype (super-agent docs/html/passero-home-1216) shows, so screenshots of the real
// app and of the prototype show the same things. Only the UI check loads it.
import type { ConversationEntry, Project, RouterConfig, WorkItem } from './model'
import { useHomeStore } from './store'

const MIN = 60_000

type Partial2 = Partial<WorkItem> & Pick<WorkItem, 'id' | 'owner' | 'title' | 'status'>

function item(now: number, minutesAgo: number, w: Partial2): WorkItem {
  return {
    kind: 'worker',
    summary: '',
    origin: '',
    unread: false,
    repo: null,
    host: 'kvm',
    agent: 'claude',
    model: 'Opus 5.5',
    effort: 'high',
    surface: 'chat',
    todo: [],
    messages: [],
    ask: null,
    file: null,
    session: null,
    ...w,
    updatedAt: now - minutesAgo * MIN
  }
}

const steps = (list: [string, boolean][]) => list.map(([text, done]) => ({ text, done }))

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
    memory: ['发布前跑 golden 截图', 'Mac 上先切 Electron 原生模块', 'ci-passero 只跑 passero-tests.mjs'],
    files: [
      { name: '改版截图页.html', kind: 'html' },
      { name: 'upstream.json', kind: 'json' }
    ],
    pinned: true,
    archived: false,
    unread: true
  }

  const P1 = 'project:p1' as const
  const P2 = 'project:p2' as const
  const codex = { agent: 'codex', model: 'gpt-6.3-astra', surface: 'terminal' as const }
  const items: WorkItem[] = [
    item(now, 3, {
      id: 'w11',
      owner: P1,
      repo: 'cst-ros',
      title: '选评估用哪个数据集',
      status: 'decide',
      unread: true,
      summary: '评估要先定数据：内部录音、公开集，还是两个都跑？',
      origin: '把评估跑起来，先定用哪份数据。',
      todo: steps([
        ['列出能用的数据', true],
        ['估每份数据跑一遍的时间', true],
        ['等你选数据', false],
        ['跑第一轮', false]
      ]),
      ask: {
        question: '评估用哪份数据？',
        context: '数据决定报告能不能拿去和上次比。内部录音最接近真实，公开集能和别人的结果对上。',
        options: [
          {
            label: '内部录音 200 条',
            detail: '上个月从板子上录的真实对话',
            pros: ['最接近真实使用'],
            cons: ['没有别人的结果可以对照'],
            warnings: []
          },
          {
            label: 'AISHELL-3 抽 500 条',
            detail: '公开集，按说话人均匀抽',
            pros: ['能和公开结果直接比'],
            cons: ['口音和噪声和板子上不一样'],
            warnings: []
          },
          {
            label: '两个都跑',
            detail: '先跑公开集，再跑内部录音',
            pros: ['报告最完整'],
            cons: [],
            warnings: ['板子要排两轮，约多 40 分钟']
          }
        ],
        recommended: 1,
        picked: null
      }
    }),
    item(now, 12, {
      id: 'w12',
      owner: P1,
      repo: 'cst-ros',
      title: '语音评估报告 v1',
      status: 'review',
      summary: '识别率 94.1%，首字延迟 P50 820ms。回一句“没问题”，或者说要改哪里。',
      origin: '把第一轮的结果写成报告。',
      todo: steps([
        ['汇总三项指标', true],
        ['画延迟分布', true],
        ['写结论和下一步', true]
      ]),
      file: { name: '评估报告-v1.md', kind: 'md', title: '语音评估报告 v1' },
      messages: [{ kind: 'agent', text: '报告写好了：识别率 94.1%，首字延迟 P50 820ms、P95 1.4s，打断成功率 88%。' }]
    }),
    item(now, 6, {
      id: 'w13',
      owner: P1,
      repo: 'cst-ros',
      title: '跑第二轮对照',
      status: 'run',
      host: 'win',
      summary: '板子上跑到 312/500，打断成功率 91%',
      origin: '用新的 VAD 参数再跑一轮，和第一轮对照。',
      todo: steps([
        ['切到新 VAD 参数', true],
        ['跑 500 条', false],
        ['和第一轮对照', false]
      ])
    }),
    item(now, 2, {
      id: 'w14',
      owner: P1,
      repo: 'cst-ros',
      title: '整理失败用例',
      status: 'run',
      ...codex,
      summary: '读第一轮的 29 条失败录音',
      origin: '把识别失败的录音分类。',
      todo: steps([
        ['导出失败录音', true],
        ['按原因分类', false],
        ['写进报告附录', false]
      ])
    }),
    item(now, 60 * 26, {
      id: 'w15',
      owner: P1,
      repo: 'cst-ros',
      title: '接入 TTS 新接口',
      status: 'done',
      origin: '接入新的 TTS 接口。'
    }),
    item(now, 25, {
      id: 'w21',
      owner: P2,
      repo: 'passero',
      title: '发不发布 1.4.312-passero.1',
      status: 'decide',
      ...codex,
      summary: 'main 合进了上游 1.4.312，还没发布。',
      origin: '上游 1.4.312 合进来了，看要不要发布。',
      todo: steps([
        ['合并上游 1.4.312', true],
        ['跑 passero-tests', true],
        ['等你决定发不发布', false]
      ]),
      ask: {
        question: '现在发布 1.4.312-passero.1 吗？',
        context: '上游这版修了 Windows 上终端偶尔卡住的问题。我们的测试全过了，Mac 的 golden 截图还没跑。',
        options: [
          {
            label: '先跑 golden 再发',
            detail: '在 Mac 上跑一遍截图，过了就发',
            pros: ['和以前每次发布一样稳'],
            cons: ['要多等约 25 分钟'],
            warnings: []
          },
          {
            label: '现在就发',
            detail: '测试已经全过',
            pros: ['Windows 卡住的修复马上到手'],
            cons: [],
            warnings: ['界面有变化的话发布后才发现']
          },
          {
            label: '等明天一起发',
            detail: '和明天的上游合在一起',
            pros: ['少发一次版'],
            cons: ['Windows 的问题多留一天'],
            warnings: []
          }
        ],
        recommended: 0,
        picked: null
      }
    }),
    item(now, 9, {
      id: 'w22',
      owner: P2,
      repo: 'passero',
      title: '修 Windows 打包签名',
      status: 'run',
      ...codex,
      host: 'win',
      summary: '第三轮：换成 signtool 的 /fd sha256',
      origin: 'Windows 安装包签名失败，修好它。'
    }),
    item(now, 1, {
      id: 'w23',
      owner: P2,
      repo: 'super-agent',
      title: '三种原型',
      status: 'run',
      summary: '做网格对比页',
      origin: '照 Claude 的 Project 做三种原型。'
    }),
    item(now, 60 * 5, { id: 'w24', owner: P2, repo: 'super-agent', title: 'ci-passero 规则同步', status: 'done' }),
    item(now, 60 * 7, { id: 'w25', owner: P2, repo: 'passero', title: '截图页记下发布', status: 'done' }),
    item(now, 18, {
      id: 'r1',
      owner: 'router',
      repo: 'Blog',
      title: '改博客错字',
      status: 'review',
      unread: true,
      summary: 'Fable 指南第 3 节两处错字改好了，已推到预览。',
      origin: '博客那篇 Fable 指南第三节有错字。'
    }),
    item(now, 4, {
      id: 'r2',
      owner: 'router',
      repo: 'littlebear-api',
      title: '查今天的充值',
      status: 'run',
      summary: '对到 14:00：有 2 笔支付回调没到账',
      origin: '帮我看看今天充值正常吗'
    }),
    item(now, 60 * 6, {
      id: 'r3',
      owner: 'router',
      repo: 'littlebear-api',
      title: '小熊API 每日小结',
      status: 'done'
    }),
    item(now, 1, {
      id: 'r4',
      owner: 'router',
      kind: 'router-ask',
      repo: 'littlebear-api',
      title: '要不要开成 Project',
      status: 'decide',
      unread: true,
      summary: '充值对账这周第三次出异常',
      ask: {
        question: '把“小熊API 对账”开成一个 Project 吗？',
        context:
          '这周第三次对出支付回调没到账，每次都是我临时派人从头查。开成 Project 以后，有一个 Lead 一直跟着，记得前几次查到的原因。',
        options: [
          {
            label: '开成 Project',
            detail: '叫“小熊API 对账”，把今天这件挪进去',
            pros: ['前几次的原因有人记着'],
            cons: ['多一个一直开着的 Lead'],
            warnings: []
          },
          {
            label: '先不用',
            detail: '照旧每次有异常再派人查',
            pros: ['什么都不用加'],
            cons: ['每次都从头查'],
            warnings: []
          },
          {
            label: '再看一周',
            detail: '下周还出现就开',
            pros: ['先确认是不是常态'],
            cons: [],
            warnings: ['这一周的异常还是临时查']
          }
        ],
        recommended: 0,
        picked: null
      }
    })
  ]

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

  const conversations: Record<string, ConversationEntry[]> = {
    router: [
      { kind: 'user', source: 'qq', text: '帮我看看今天充值正常吗' },
      { kind: 'agent', text: '好，派了一个 Worker 去对账。', workerRef: 'r2' },
      { kind: 'user', source: 'discord', text: '博客那篇 Fable 指南第三节有错字' },
      { kind: 'agent', text: '收到，交给 Blog 的 Worker 了。', workerRef: 'r1' },
      { kind: 'agent', workerRef: 'r1', text: '改好了：第 3 节“推里”改成“推理”，“上下问”改成“上下文”。预览已经更新，等你验收。' },
      { kind: 'user', source: 'passero', text: 'cst-ros 那边评估做到哪了' },
      {
        kind: 'agent',
        projectRef: 'p1',
        text: '语音评估：在做 2 件，等你 2 件。“选数据集”要你拿主意，“报告 v1”写好了等你看。第二轮对照跑到 312/500。'
      },
      {
        kind: 'agent',
        workerRef: 'r2',
        text: '充值对到 14:00，有 2 笔支付回调没到账。这是这周第三次了，我想把对账开成一个 Project，选项在下面。'
      }
    ],
    'project:p1': [
      { kind: 'day', text: '昨天' },
      { kind: 'agent', text: '你好，这里是 cst-ros 语音评估。你交代的事我开 Worker 去做，做完或要你拿主意时我在这里说。' },
      { kind: 'user', text: '先把评估跑起来，数据你帮我看看用哪份。另外把失败的录音整理一下。' },
      { kind: 'agent', text: '好，开了两个 Worker：', workerList: ['w11', 'w14'] },
      { kind: 'day', text: '今天' },
      {
        kind: 'agent',
        workerRef: 'w12',
        text: '报告 v1 写好了：识别率 94.1%，首字延迟 P50 820ms、P95 1.4s，打断成功率 88%。',
        file: { name: '评估报告-v1.md', kind: 'md', title: '语音评估报告 v1' }
      },
      { kind: 'user', text: '再用新的 VAD 参数跑一轮对照' },
      { kind: 'agent', text: '好，交给一个新的 Worker，跑在 Windows 那台连着板子的电脑上。', workerRef: 'w13' },
      { kind: 'card', workerId: 'w11' }
    ],
    'project:p2': [
      { kind: 'agent', text: '早上的上游合并做完了：1.4.312 合进 main，测试全过。发不发布要你定，选项在下面。', workerRef: 'w21' },
      { kind: 'user', text: 'Windows 安装包签名还是失败，修一下' },
      { kind: 'agent', text: '交给 Codex 在 Windows 上修，已经是第三轮了。', workerRef: 'w22' },
      { kind: 'user', text: '照 Claude 的 Project 做三种原型' },
      { kind: 'agent', text: '好，开了一个 Worker。', workerRef: 'w23' }
    ]
  }

  return { router, projects: [p1, p2], items, conversations }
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
}
