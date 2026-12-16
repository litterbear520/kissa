// Terminal stubs for the home drivers: shell scripts on PATH that print what the prototype's terminal Router,
// Leads and Workers show, then wait.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-home-'))
export const stubDir = path.join(work, 'bin')
fs.mkdirSync(stubDir)

const E = '\\033['
const tui = (name: string, lines: string[]): string => {
  const file = path.join(stubDir, name)
  const body = lines.map((l) => `printf '%b\\n' "${l.replace(/"/g, '\\"')}"`).join('\n')
  // Redrawn every second: a pane that attaches after the first print still shows the lines within a second.
  const draw = `printf '\\033[H\\033[2J'\n${body}`
  fs.writeFileSync(file, `#!/bin/sh\nwhile true; do\n${draw}\nsleep 1\ndone\n`, { mode: 0o755 })
  return file
}
const banner = (who: string) =>
  `${E}38;5;173m╭──────────────────────────────────────────────╮${E}0m\n${E}38;5;173m│${E}0m ${E}38;5;173m✻${E}0m ${E}1mClaude Code${E}0m ${E}38;5;173mOpus 5.5 · ${who}${E}0m`
const u = (t: string) => `${E}2m>${E}0m ${t}`
const a = (t: string) => `● ${t}`
const w = (t: string) => `${E}2m  ⎿ Worker “${t}”${E}0m`

export const ROUTER = tui('router-stub', [
  banner('Router · --channels qq,discord'),
  '',
  u(`${E}36m<channel source="qq">${E}0m 帮我看看今天充值正常吗`),
  a('好，派了一个 Worker 去对账。'),
  w('查今天的充值'),
  u(`${E}36m<channel source="discord">${E}0m 博客那篇 Fable 指南第三节有错字`),
  a('收到，交给 Blog 的 Worker 了。'),
  w('改博客错字'),
  a('改好了：第 3 节“推里”改成“推理”，“上下问”改成“上下文”。预览已经更新，等你验收。'),
  w('改博客错字'),
  u(`${E}36m<channel source="passero">${E}0m cst-ros 那边评估做到哪了`),
  a(
    '语音评估：在做 2 件，等你 2 件。“选数据集”要你拿主意，“报告 v1”写好了等你看。第二轮对照跑到 312/500。'
  ),
  a(
    '充值对到 14:00，有 2 笔支付回调没到账。这是这周第三次了，我想把对账开成一个 Project，选项在下面。'
  ),
  w('查今天的充值')
])
export const LEAD2 = tui('lead-passero-stub', [
  banner('Lead · Passero 开发'),
  '',
  a('早上的上游合并做完了：1.4.312 合进 main，测试全过。发不发布要你定，选项在下面。'),
  w('发不发布 1.4.312-passero.1'),
  u('Windows 安装包签名还是失败，修一下'),
  a('交给 Codex 在 Windows 上修，已经是第三轮了。'),
  w('修 Windows 打包签名'),
  u('照 Claude 的 Project 做三种原型'),
  a('好，开了一个 Worker。'),
  w('三种原型')
])
export const LEAD1 = tui('lead-cst-stub', [
  banner('Lead · cst-ros 语音评估'),
  '',
  a('你好，这里是 cst-ros 语音评估。你交代的事我开 Worker 去做，做完或要你拿主意时我在这里说。'),
  u('先把评估跑起来，数据你帮我看看用哪份。另外把失败的录音整理一下。'),
  a('好，开了两个 Worker：选评估用哪个数据集、整理失败用例'),
  a('报告 v1 写好了：识别率 94.1%，首字延迟 P50 820ms、P95 1.4s，打断成功率 88%。'),
  u('再用新的 VAD 参数再跑一轮对照'),
  a('好，交给一个新的 Worker，跑在 Windows 那台连着板子的电脑上。')
])
export const workerStub = (name: string, title: string, lines: string[]) =>
  tui(name, [banner(`Worker · ${title}`), '', ...lines])
