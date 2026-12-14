import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

const REPO = fileURLToPath(new URL('..', import.meta.url))

const HOOKS = [
  {
    file: 'src/renderer/src/components/sidebar/worktree-list/rows/SectionHeader.tsx',
    contains: [
      "import { ProjectFolderIcon } from '@/passero/sidebar/ProjectFolderIcon'",
      'isRepoHeader ? (',
      '<ProjectFolderIcon open={canToggle && !isHeaderCollapsed} />'
    ],
    why: 'Project rows show a folder that is open while their rows show, instead of the repo mark. Project group headers keep their own icon.',
    onConflict:
      "Keep upstream's version, then put the ProjectFolderIcon branch back in front of its glyph for repo headers only. The glyph box no longer draws RepoMark or RepoIconGlyph because project rows never reach it, so upstream edits to those branches resolve by keeping them removed. If upstream renames canToggle or isHeaderCollapsed, pass the value that is true when the header has rows under it and is not collapsed."
  },
  {
    file: 'src/renderer/src/components/sidebar/hidden-projects/HiddenProjectsSectionSurface.tsx',
    contains: [
      "import { ProjectFolderIcon } from '@/passero/sidebar/ProjectFolderIcon'",
      '<ProjectFolderIcon open={false} />'
    ],
    why: 'Hidden project rows show a closed folder instead of the repo mark.',
    onConflict:
      "Keep upstream's version, then put <ProjectFolderIcon open={false} /> back where the row draws RepoMark, and drop the RepoMark import if nothing else uses it."
  },
  {
    file: 'src/renderer/src/assets/main.css',
    contains: ["@import '../passero/theme/passero-dark.css';"],
    why: 'Loads the Passero dark palette (src/renderer/src/passero/theme/passero-dark.css) for every renderer entry and the component fixtures.',
    onConflict:
      "Keep upstream's version, then put the import back right after the last @import of a stylesheet. If upstream adds a dark token that a Passero surface should paint, set it in passero-dark.css, not here."
  },
  {
    file: 'src/shared/terminal-themes/defaults.ts',
    contains: ["background: '#1e1e1e'", "cursorAccent: '#1e1e1e'"],
    why: "The default dark terminal sits on the same #1e1e1e as Passero's main area, so terminals and chat read as one surface.",
    onConflict:
      "Keep upstream's version of the Ghostty Default Style Dark palette, then set its background and cursorAccent back to #1e1e1e. If upstream renames or replaces the default dark theme, do the same to the new default."
  },
  {
    file: 'src/main/runtime/client/settings/runtime-client-settings-terminal-themes.test.ts',
    contains: ["toBe('#1e1e1e')"],
    why: 'Expects the default dark terminal background Passero sets in src/shared/terminal-themes/defaults.ts.',
    onConflict:
      "Keep upstream's version, then expect the default dark terminal background to be #1e1e1e."
  },
  {
    file: 'src/renderer/src/components/onboarding/onboarding-theme-looks.ts',
    contains: ["background: '#1e1e1e'", "sidebar: '#1b1b1b'", "primary: '#3fb6a8'"],
    why: "The onboarding dark preview shows Passero's dark palette from passero-dark.css.",
    onConflict:
      "Keep upstream's version, then copy background, sidebar, foreground, mutedForeground, border, accent and primary for dark from passero-dark.css into BUILT_IN_CHROME.dark."
  }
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
  })
}
