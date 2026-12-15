import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { HOOKS as leftSidebar } from './upstream-hooks/left-sidebar.mjs'
import { HOOKS as themeAndMark } from './upstream-hooks/theme-and-mark.mjs'
import { HOOKS as recentAndHistory } from './upstream-hooks/recent-and-history.mjs'
import { HOOKS as greetingAndNewChat } from './upstream-hooks/greeting-and-new-chat.mjs'
import { HOOKS as rightSidebar } from './upstream-hooks/right-sidebar.mjs'
import { HOOKS as modelPicker } from './upstream-hooks/model-picker.mjs'
import { HOOKS as greetingAndWindows } from './upstream-hooks/greeting-and-windows.mjs'
import { HOOKS as detailsPanel } from './upstream-hooks/details-panel.mjs'
import { HOOKS as tabBarAndStatusBar } from './upstream-hooks/tab-bar-and-status-bar.mjs'
import { HOOKS as composer } from './upstream-hooks/composer.mjs'
import { HOOKS as bottomTerminal } from './upstream-hooks/bottom-terminal.mjs'
import { HOOKS as botPageTabs } from './upstream-hooks/bot-page-tabs.mjs'
import { HOOKS as mobileWebEmptyWorkspace } from './upstream-hooks/mobile-web-empty-workspace.mjs'
import { HOOKS as pairedCreateOneTerminal } from './upstream-hooks/paired-create-one-terminal.mjs'

const REPO = fileURLToPath(new URL('..', import.meta.url))

const HOOKS = [
  ...leftSidebar,
  ...themeAndMark,
  ...recentAndHistory,
  ...greetingAndNewChat,
  ...rightSidebar,
  ...modelPicker,
  ...greetingAndWindows,
  ...detailsPanel,
  ...tabBarAndStatusBar,
  ...composer,
  ...bottomTerminal,
  ...botPageTabs,
  ...mobileWebEmptyWorkspace,
  ...pairedCreateOneTerminal
]

for (const hook of HOOKS) {
  test(`${hook.file} keeps Passero's hook`, () => {
    const path = join(REPO, hook.file)
    const advice = `${hook.file}: ${hook.why} On conflict: ${hook.onConflict}`
    assert.ok(existsSync(path), `missing file. ${advice}`)
    const text = readFileSync(path, 'utf8')
    assert.deepEqual(
      hook.contains.filter((needle) => !text.includes(needle)),
      [],
      `missing text. ${advice}`
    )
    assert.deepEqual(
      (hook.absent ?? []).filter((needle) => text.includes(needle)),
      [],
      `text that should be gone is back. ${advice}`
    )
  })
}
