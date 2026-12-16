export type Hist = {
  t: string
  last: string
  ag: 'claude' | 'codex'
  where: 'main' | 'archived' | 'elsewhere'
  n: number
  sub: number
  agoMin: number
  model: string
}

// Session history rows shaped like the prototype's list, Claude and Codex only.
export const HIST: Hist[] = [
  {
    t: 'Passero UI设计优化方向',
    last: '问候语的调查已经回来，存进了 docs/greetings.md',
    ag: 'claude',
    where: 'main',
    n: 60,
    sub: 2,
    agoMin: 0,
    model: 'claude-opus-5-5'
  },
  {
    t: '修复会话重启：失败时自动重试',
    last: '修好了。子任务没有交结果就退出时，改用重试重新开始。',
    ag: 'claude',
    where: 'main',
    n: 245,
    sub: 3,
    agoMin: 180,
    model: 'claude-opus-5-5'
  },
  {
    t: 'Handoff 发布会话回顾',
    last: 'The cleanup is done. The release workflow takes about 25 minutes.',
    ag: 'claude',
    where: 'elsewhere',
    n: 2494,
    sub: 18,
    agoMin: 300,
    model: 'claude-opus-5-5'
  },
  {
    t: '代码审查：启动重试',
    last: '我先跑一遍相关测试，再逐个文件看。',
    ag: 'codex',
    where: 'main',
    n: 7,
    sub: 0,
    agoMin: 181,
    model: 'gpt-6.3-codex'
  },
  {
    t: '实测网关的开关',
    last: '信箱里没有新信，刚才的提醒对应的是两个测试任务的结果。',
    ag: 'claude',
    where: 'main',
    n: 273,
    sub: 1,
    agoMin: 360,
    model: 'claude-opus-5-5'
  },
  {
    t: '同步上游 Orca 合并冲突',
    last: '冲突解完了，Linux、Mac、分支编译都通过，等审查。',
    ag: 'codex',
    where: 'elsewhere',
    n: 41,
    sub: 0,
    agoMin: 1500,
    model: 'gpt-6.3-codex'
  },
  {
    t: '机器人人设评测复盘',
    last: '不用评委的评测跑完了，三条教训记进了笔记。',
    ag: 'claude',
    where: 'elsewhere',
    n: 182,
    sub: 4,
    agoMin: 2900,
    model: 'claude-opus-5-5'
  },
  {
    t: 'Passero 图标定稿',
    last: '麻雀图标定稿，旧的迭代都删了。',
    ag: 'claude',
    where: 'archived',
    n: 316,
    sub: 6,
    agoMin: 2950,
    model: 'claude-fable-5-1'
  },
  {
    t: 'review-0001',
    last: '独立审查完成，[审查报告] 写在 reports/review/。',
    ag: 'codex',
    where: 'main',
    n: 7,
    sub: 0,
    agoMin: 4400,
    model: 'gpt-6.3-codex'
  },
  {
    t: '群聊频道接入',
    last: '插件装好了，本地安装的坑记在 channel.md。',
    ag: 'claude',
    where: 'archived',
    n: 520,
    sub: 9,
    agoMin: 7300,
    model: 'claude-opus-5-5'
  },
  {
    t: '自动整理笔记',
    last: '这一轮合并了 6 条重复的笔记，删了 2 条过时的。',
    ag: 'claude',
    where: 'main',
    n: 88,
    sub: 2,
    agoMin: 8700,
    model: 'claude-sonnet-5-5'
  },
  {
    t: 'Passero CI 同步失败排查',
    last: '上游改了 preload 的导出名，已经跟着改。',
    ag: 'codex',
    where: 'elsewhere',
    n: 64,
    sub: 1,
    agoMin: 10200,
    model: 'gpt-6.3-codex'
  }
]

let uuids = 0
/** Ids in the seeded history count up, so session ids and log lines are the same in every run. */
export function fixedUuid(): string {
  uuids += 1
  return `00000000-0000-4000-8000-${uuids.toString(16).padStart(12, '0')}`
}
