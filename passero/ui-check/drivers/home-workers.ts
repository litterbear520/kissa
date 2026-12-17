import type { WorkerScreen } from './home-stubs'

export type WorkerSeed = {
  id: string
  repo: string
  title: string
  agent: 'claude' | 'codex'
  state: 'working' | 'waiting' | 'done'
  /** What its terminal shows once a screen opens it. */
  screen?: WorkerScreen
}

export const WORKERS: WorkerSeed[] = [
  {
    id: 'w11',
    repo: 'cst-ros',
    title: '选评估用哪个数据集',
    agent: 'claude',
    state: 'waiting',
    screen: {
      agent: 'claude',
      where: 'cst-ros · KVM',
      origin: '把评估跑起来，先定用哪份数据。',
      todo: [
        ['列出能用的数据', true],
        ['估每份数据跑一遍的时间', true],
        ['等你选数据', false],
        ['跑第一轮', false]
      ]
    }
  },
  {
    id: 'w12',
    repo: 'cst-ros',
    title: '语音评估报告 v1',
    agent: 'claude',
    state: 'done',
    screen: {
      agent: 'claude',
      where: 'cst-ros · KVM',
      origin: '把第一轮的结果写成报告。',
      todo: [
        ['汇总三项指标', true],
        ['画延迟分布', true],
        ['写结论和下一步', true]
      ],
      said: ['报告写好了：识别率 94.1%，首字延迟 P50 820ms、P95 1.4s，打断成功率 88%。']
    }
  },
  {
    id: 'w13',
    repo: 'cst-ros',
    title: '跑第二轮对照',
    agent: 'claude',
    state: 'working'
  },
  {
    id: 'w14',
    repo: 'cst-ros',
    title: '整理失败用例',
    agent: 'codex',
    state: 'working'
  },
  {
    id: 'w21',
    repo: 'passero',
    title: '发不发布 1.4.312-passero.1',
    agent: 'codex',
    state: 'waiting'
  },
  {
    id: 'w22',
    repo: 'passero',
    title: '修 Windows 打包签名',
    agent: 'codex',
    state: 'working',
    screen: {
      agent: 'codex',
      where: 'passero · Windows',
      origin: 'Windows 安装包签名失败，修好它。',
      todo: [
        ['复现签名失败', true],
        ['换签名参数', true],
        ['在 Windows 上装一次', false]
      ],
      note: '第三轮：换成 signtool 的 /fd sha256',
      working: '• Working (9分钟 · esc to interrupt)'
    }
  },
  {
    id: 'w23',
    repo: 'super-agent',
    title: '三种原型',
    agent: 'claude',
    state: 'working'
  },
  {
    id: 'r1',
    repo: 'Blog',
    title: '改博客错字',
    agent: 'claude',
    state: 'done'
  },
  {
    id: 'r2',
    repo: 'littlebear-api',
    title: '查今天的充值',
    agent: 'claude',
    state: 'working'
  },
  {
    id: 'r3',
    repo: 'littlebear-api',
    title: '小熊API 每日小结',
    agent: 'claude',
    state: 'done'
  }
]
