import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { SHARED_SKILLS_PROMPT } from './shared-skills-prompt'

const BLOG = join(homedir(), 'workspace', 'Blog', 'blog', 'home-repo-pattern', 'index.mdx')

it.skipIf(!existsSync(BLOG))('is the blog post’s prompt, character for character', () => {
  const block = readFileSync(BLOG, 'utf8').split('\n').slice(119, 188).join('\n')
  expect(SHARED_SKILLS_PROMPT).toBe(block)
})
