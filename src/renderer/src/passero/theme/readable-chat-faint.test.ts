import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import {
  paintedThemeColors,
  safePluginThemeTokens
} from '@/app-shell/appearance/plugin-theme-tokens'
import { completePluginAppThemeTokens } from '../../../../shared/plugins/artifacts/plugin-theme-artifact'
import {
  contrastRatio,
  hexToRgb,
  mix,
  over,
  type Rgba
} from '../../../../shared/color/rgba-contrast'
import { withReadableChatFaint } from './readable-chat-faint'

// Hex and the two-hex color-mix() that completePluginAppThemeTokens derives, as the browser resolves them.
const probe = (value: string): Rgba | null => {
  const text = value.trim()
  if (/^#[0-9a-f]{6}$/i.test(text)) {
    return hexToRgb(text)
  }
  const m = /^color-mix\(in srgb, (#[0-9a-f]{6}) ([\d.]+)%, (#[0-9a-f]{6})\)$/i.exec(text)
  return m ? mix(hexToRgb(m[1]), hexToRgb(m[3]), Number(m[2])) : null
}

// What main.css paints under a plugin theme for the tokens these themes omit.
const DARK_BUILT_INS = {
  '--background': '#0a0a0a',
  '--foreground': '#f0f0f0',
  '--card': '#171717',
  '--popover': '#171717',
  '--muted': '#262626',
  '--muted-foreground': '#acacac',
  '--accent': '#404040'
}

const LAUNCH = fileURLToPath(new URL('../../../../../resources/plugins/launch', import.meta.url))
const bundledDarkThemes = readdirSync(LAUNCH).flatMap((plugin) => {
  const dir = join(LAUNCH, plugin, 'themes')
  if (!existsSync(dir)) {
    return []
  }
  return readdirSync(dir)
    .filter((file) => file.includes('dark'))
    .map((file): [string, Record<string, string>] => [
      file,
      JSON.parse(readFileSync(join(dir, file), 'utf8')).tokens
    ])
})

const round = ([r, g, b, a]: Rgba): Rgba => [Math.round(r), Math.round(g), Math.round(b), a]

function faintContrasts(tokens: Record<string, string>): number[] {
  const theme = completePluginAppThemeTokens(tokens)
  const safe = withReadableChatFaint(
    safePluginThemeTokens(theme, 'dark', DARK_BUILT_INS, probe),
    'dark',
    DARK_BUILT_INS,
    probe
  )
  const effective = paintedThemeColors(safe, 'dark', DARK_BUILT_INS, probe)
  const canvas = round(effective('--chat-canvas')!)
  const faint = round(over(effective('--chat-muted-foreground')!, canvas))
  const code = round(over(effective('--chat-code-block')!, canvas))
  return [contrastRatio(faint, canvas), contrastRatio(faint, code)]
}

const THEMES: [string, Record<string, string>][] = [
  ['background and foreground only', { '--background': '#282828', '--foreground': '#bbbbbb' }],
  ['another minimal theme', { '--background': '#1e1e1e', '--foreground': '#b6b6b6' }],
  ...bundledDarkThemes
]

describe('withReadableChatFaint', () => {
  it.each(THEMES)('keeps faint chat text at 4.5:1 for %s', (_name, tokens) => {
    for (const ratio of faintContrasts(tokens)) {
      expect(ratio).toBeGreaterThanOrEqual(4.5)
    }
  })
})
