// The prototype's Workers that run in a workspace of their own (super-agent docs/html/passero-home-1216).
const a = (t: string) => `● ${t}`

export type WorkerSeed = {
  id: string
  repo: string
  branch: string
  title: string
  agent: 'claude' | 'codex'
  state: 'working' | 'waiting' | 'done'
  lines: string[]
}

export const WORKERS: WorkerSeed[] = [
  {
    id: 'w11',
    repo: 'cst-ros',
    branch: 'eval-dataset',
    title: '选评估用哪个数据集',
    agent: 'claude',
    state: 'waiting',
    lines: [
      a('先列步骤，再一步一步做。'),
      '  ✔ 列出能用的数据',
      '  ✔ 估每份数据跑一遍的时间',
      '  ◻ 等你选数据',
      '  ◻ 跑第一轮'
    ]
  },
  {
    id: 'w12',
    repo: 'cst-ros',
    branch: 'eval-report',
    title: '语音评估报告 v1',
    agent: 'claude',
    state: 'done',
    lines: [a('报告写好了：识别率 94.1%，首字延迟 P50 820ms、P95 1.4s，打断成功率 88%。')]
  },
  {
    id: 'w13',
    repo: 'cst-ros',
    branch: 'eval-round2',
    title: '跑第二轮对照',
    agent: 'claude',
    state: 'working',
    lines: [a('板子上跑到 312/500，打断成功率 91%')]
  },
  {
    id: 'w14',
    repo: 'cst-ros',
    branch: 'failed-cases',
    title: '整理失败用例',
    agent: 'codex',
    state: 'working',
    lines: [a('读第一轮的 29 条失败录音')]
  },
  {
    id: 'w21',
    repo: 'passero',
    branch: 'release-1.4.312',
    title: '发不发布 1.4.312-passero.1',
    agent: 'codex',
    state: 'waiting',
    lines: [a('main 合进了上游 1.4.312，还没发布。')]
  },
  {
    id: 'w22',
    repo: 'passero',
    branch: 'win-signing',
    title: '修 Windows 打包签名',
    agent: 'codex',
    state: 'working',
    lines: [a('第三轮：换成 signtool 的 /fd sha256')]
  },
  {
    id: 'w23',
    repo: 'super-agent',
    branch: 'three-prototypes',
    title: '三种原型',
    agent: 'claude',
    state: 'working',
    lines: [a('做网格对比页')]
  },
  {
    id: 'r1',
    repo: 'Blog',
    branch: 'fix-typos',
    title: '改博客错字',
    agent: 'claude',
    state: 'done',
    lines: [a('Fable 指南第 3 节两处错字改好了，已推到预览。')]
  },
  {
    id: 'r2',
    repo: 'littlebear-api',
    branch: 'recharge-check',
    title: '查今天的充值',
    agent: 'claude',
    state: 'working',
    lines: [a('对到 14:00：有 2 笔支付回调没到账')]
  }
]
