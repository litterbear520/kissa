import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-home-'))
export const stubDir = path.join(work, 'bin')
fs.mkdirSync(stubDir)

// The prototype's terminal colours (app.css .tui): text, dim user lines, tags, done marks, banner.
const E = '\\033['
const rgb = (hex: string) =>
  `${E}38;2;${[1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)).join(';')}m`
const R = `${E}0m`
const TEXT = rgb('#d4d4d4')
const DIM = rgb('#8b8b8b')
const quote = (t: string) => t.replace(/(["`$\\])/g, '\\$1')

type Foot = { prompt: string; hint?: string }

// A TUI that redraws every second: lines from the top, the input box on the last rows, no cursor.
const tui = (name: string, lines: string[], foot: Foot): string => {
  const file = path.join(stubDir, name)
  const body = lines.map((l) => `printf '%b\\n' "${quote(l)}"`).join('\n')
  const footRows = foot.hint ? 3 : 2
  const footLines = [
    `printf '%b' "${rgb('#333333')}$rule${R}\\n"`,
    `printf '%b' "${rgb('#9a9a9a')}>${R} ${rgb('#6a6a6a')}${quote(foot.prompt)}${R}"`,
    ...(foot.hint ? [`printf '%b' "\\n${rgb('#6a6a6a')}${quote(foot.hint)}${R}"`] : [])
  ].join('\n')
  const script = `#!/bin/sh
while true; do
printf '\\033[?25l'
set -- $(stty size 2>/dev/null || echo 40 120)
rule=$(printf '%*s' "$2" '' | sed 's/ /─/g')
printf '\\033[H\\033[2J'
${body}
printf '\\033[%d;1H' $(($1 - ${footRows - 1}))
${footLines}
sleep 1
done
`
  fs.writeFileSync(file, script, { mode: 0o755 })
  return file
}

const cells = (t: string) => [...t].reduce((n, c) => n + (c.codePointAt(0)! >= 0x2e80 ? 2 : 1), 0)
const banner = (glyph: string, name: string, rest: string, color: string): string[] => {
  const line = '─'.repeat(cells(`${glyph} ${name}  ${rest}`) + 3)
  return [
    `${color}╭${line}╮${R}`,
    `${color}│ ${glyph}${R} ${E}1m${rgb('#e6e6e6')}${name}${R}  ${color}${rest}  │${R}`,
    `${color}╰${line}╯${R}`
  ]
}
const claude = (rest: string) => banner('✻', 'Claude Code', rest, rgb('#d97757'))
const codex = (rest: string) => banner('>_', 'OpenAI Codex', rest, rgb('#8b8b8b'))
const tag = (t: string) => `${rgb('#7fb6ff')}${t}${R}`
const u = (t: string) => `${rgb('#6a6a6a')}>${R} ${rgb('#9a9a9a')}${t}${R}`
const a = (t: string) => `${rgb('#e6e6e6')}●${R} ${TEXT}${t}${R}`
const w = (t: string) => `${DIM}  ⎿ Worker “${t}”${R}`
const todo = (t: string, done: boolean, note = '') =>
  done ? `${rgb('#4cc38a')}  ✓ ${t}${R}` : `${TEXT}  ○ ${t}${R}${note ? `${DIM}  ${note}${R}` : ''}`

export const ROUTER = tui(
  'router-stub',
  [
    ...claude('Opus 5.5 · Router · --channels qq,discord'),
    u(`${tag('<channel source="qq">')}${rgb('#9a9a9a')} 帮我看看今天充值正常吗`),
    a('好，派了一个 Worker 去对账。'),
    w('查今天的充值'),
    u(`${tag('<channel source="discord">')}${rgb('#9a9a9a')} 博客那篇 Fable 指南第三节有错字`),
    a('收到，交给 Blog 的 Worker 了。'),
    w('改博客错字'),
    a('改好了：第 3 节“推里”改成“推理”，“上下问”改成“上下文”。预览已经更新，等你验收。'),
    w('改博客错字'),
    u(`${tag('<channel source="passero">')}${rgb('#9a9a9a')} cst-ros 那边评估做到哪了`),
    a(
      '语音评估：在做 2 件，等你 2 件。“选数据集”要你拿主意，“报告 v1”写好了等你看。第二轮对照跑到 312/500。'
    ),
    a(
      '充值对到 14:00，有 2 笔支付回调没到账。这是这周第三次了，我想把对账开成一个 Project，选项在下面。'
    ),
    w('查今天的充值')
  ],
  { prompt: '向 Router 说话', hint: '? for shortcuts · cwd ~/workspace/super-agent/router' }
)
export const LEAD2 = tui(
  'lead-passero-stub',
  [
    ...claude('Opus 5.5 · Lead · Passero 开发'),
    a('早上的上游合并做完了：1.4.312 合进 main，测试全过。发不发布要你定，选项在下面。'),
    w('发不发布 1.4.312-passero.1'),
    u('Windows 安装包签名还是失败，修一下'),
    a('交给 Codex 在 Windows 上修，已经是第三轮了。'),
    w('修 Windows 打包签名'),
    u('照 Claude 的 Project 做三种原型'),
    a('好，开了一个 Worker。'),
    w('三种原型')
  ],
  { prompt: '向 Lead 交代一件活', hint: '? for shortcuts · cwd ~/workspace/projects/Passero 开发' }
)
export const LEAD1 = tui(
  'lead-cst-stub',
  [
    ...claude('Opus 5.5 · Lead · cst-ros 语音评估'),
    a('你好，这里是 cst-ros 语音评估。你交代的事我开 Worker 去做，做完或要你拿主意时我在这里说。'),
    u('先把评估跑起来，数据你帮我看看用哪份。另外把失败的录音整理一下。'),
    a('好，开了两个 Worker：选评估用哪个数据集、整理失败用例'),
    a('报告 v1 写好了：识别率 94.1%，首字延迟 P50 820ms、P95 1.4s，打断成功率 88%。'),
    u('再用新的 VAD 参数再跑一轮对照'),
    a('好，交给一个新的 Worker，跑在 Windows 那台连着板子的电脑上。')
  ],
  {
    prompt: '向 Lead 交代一件活',
    hint: '? for shortcuts · cwd ~/workspace/projects/cst-ros 语音评估'
  }
)

/** A Worker's terminal as the prototype draws one: banner, the ask, its steps, then what it said. */
export type WorkerScreen = {
  agent: 'claude' | 'codex'
  where: string
  origin: string
  todo: [string, boolean][]
  note?: string
  said?: string[]
  working?: string
}

export const workerStub = (name: string, s: WorkerScreen) => {
  const cur = s.todo.findIndex(([, done]) => !done)
  return tui(
    name,
    [
      ...(s.agent === 'codex'
        ? codex(`gpt-6.3-astra · ${s.where}`)
        : claude(`Opus 5.5 · ${s.where}`)),
      u(s.origin),
      ...s.todo.map(([t, done], i) => todo(t, done, i === cur ? s.note : '')),
      ...(s.said ?? []).map(a),
      ...(s.working ? [`${DIM}${s.working}${R}`] : [])
    ],
    { prompt: '在 Worker 里回复' }
  )
}
