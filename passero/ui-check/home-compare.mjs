#!/usr/bin/env node
// Builds the side-by-side page: each prototype screen next to the real app's shot of the same screen.
// Usage: node passero/ui-check/home-compare.mjs <prototype shots dir> <app shots dir> <out dir> [title]
// Shots pair by name: <name>.png in the prototype dir, passero-<name>.png in the app dir.
import fs from 'node:fs'
import path from 'node:path'

const [protoDir, appDir, outDir, title = 'Router 和 Projects：原型和实现'] = process.argv.slice(2)
if (!protoDir || !appDir || !outDir) {
  console.error('usage: home-compare.mjs <prototype dir> <app dir> <out dir> [title]')
  process.exit(2)
}

const NAMES = {
  '01-router-items': 'Router · 事项',
  '02-router-chats': 'Router · 聊天',
  '03-router-conn': 'Router · 连接器',
  '04-router-files': 'Router · 文件',
  '05-router-report': 'Router · 开发日报',
  '06-project-chat-lead': 'Project · 聊天的 Lead',
  '07-project-term-lead': 'Project · 终端的 Lead',
  '08-worker-decide': 'Worker · 等你决定',
  '09-worker-review': 'Worker · 等你验收',
  '10-worker-terminal': 'Worker · 终端',
  '11-projects-page': 'Projects 页',
  '12-new-project': '新建 Project',
  '13-settings-general': '设置 · 通用',
  '15-pmenu': 'Project 的菜单',
  '16-tplus': '标签栏的 +',
  '17-rmenu': 'Router 的菜单',
  '18-more': '侧栏的更多',
  '19-sbtree': '侧栏的树形',
  '20-repos-open': '仓库展开',
  '21-router-ask-open': 'Router 的提问',
  '22-rplus': '右侧栏的 +',
  '23-project-rsb-files': 'Project · 文件',
  '24-project-rsb-conn': 'Project · 连接器',
  '25-ws-page': '工作区页'
}

fs.mkdirSync(path.join(outDir, 'proto'), { recursive: true })
fs.mkdirSync(path.join(outDir, 'app'), { recursive: true })
const rows = []
for (const file of fs
  .readdirSync(protoDir)
  .filter((f) => f.endsWith('.png'))
  .sort()) {
  const name = file.replace(/\.png$/, '')
  const app = path.join(appDir, `passero-${name}.png`)
  fs.copyFileSync(path.join(protoDir, file), path.join(outDir, 'proto', file))
  const hasApp = fs.existsSync(app)
  if (hasApp) {
    fs.copyFileSync(app, path.join(outDir, 'app', file))
  }
  rows.push({ name, label: NAMES[name] ?? name, hasApp })
}

const esc = (s) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<style>
:root{color-scheme:dark;--bg:#141414;--tx:#d4d4d4;--tx2:#8b8b8b;--line:#2b2b2b}
body{margin:0;background:var(--bg);color:var(--tx);font:13px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC",system-ui,sans-serif}
header{position:sticky;top:0;z-index:2;background:var(--bg);border-bottom:1px solid var(--line);padding:12px 16px;display:flex;gap:16px;align-items:baseline;flex-wrap:wrap}
h1{font-size:16px;margin:0;font-weight:600}
nav a{color:var(--tx2);margin-right:10px;text-decoration:none;white-space:nowrap}
nav a:hover{color:var(--tx)}
section{padding:16px;border-bottom:1px solid var(--line)}
h2{font-size:14px;margin:0 0 10px;font-weight:600}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}
figure{margin:0}
figcaption{color:var(--tx2);font-size:12px;margin-bottom:4px}
img{width:100%;height:auto;border:1px solid var(--line);border-radius:6px;display:block}
.none{border:1px dashed var(--line);border-radius:6px;aspect-ratio:1440/900;display:flex;align-items:center;justify-content:center;color:var(--tx2)}
@media (max-width:900px){.pair{grid-template-columns:1fr}}
</style></head><body>
<header><h1>${esc(title)}</h1><nav>${rows.map((r) => `<a href="#${r.name}">${esc(r.label)}</a>`).join('')}</nav></header>
${rows
  .map(
    (r) => `<section id="${r.name}"><h2>${esc(r.label)}</h2><div class="pair">
<figure><figcaption>原型</figcaption><img loading="lazy" src="proto/${r.name}.png" alt=""></figure>
<figure><figcaption>Passero</figcaption>${r.hasApp ? `<img loading="lazy" src="app/${r.name}.png" alt="">` : '<div class="none">没有截图</div>'}</figure>
</div></section>`
  )
  .join('\n')}
</body></html>
`
fs.writeFileSync(path.join(outDir, 'index.html'), html)
console.log(
  `${rows.filter((r) => r.hasApp).length}/${rows.length} screens paired → ${path.join(outDir, 'index.html')}`
)
