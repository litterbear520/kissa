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
