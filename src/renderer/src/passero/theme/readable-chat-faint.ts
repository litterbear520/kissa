import { paintedThemeColors } from '@/app-shell/appearance/plugin-theme-tokens'
import type { ColorProbe } from '../../../../shared/color/browser-color-probe'
import {
  contrastRatio,
  over,
  readableOn,
  rgbaToHex,
  type Rgba
} from '../../../../shared/color/rgba-contrast'

const FAINT = '--chat-muted-foreground'
const MINIMUM = 4.5

// Why round: the browser paints 8-bit channels, which can drop a just-passing mix under the minimum.
const painted = ([r, g, b, a]: Rgba): Rgba => [Math.round(r), Math.round(g), Math.round(b), a]

/** Lifts faint chat text a theme leaves to main.css to 4.5:1; the contrast check only judges theme-set colors. */
export function withReadableChatFaint(
  tokens: Readonly<Record<string, string>>,
  base: 'light' | 'dark',
  builtIns: Readonly<Record<string, string>>,
  probe: ColorProbe
): Record<string, string> {
  if (tokens[FAINT]) {
    return { ...tokens }
  }
  const effective = paintedThemeColors(tokens, base, builtIns, probe)
  const faint = effective(FAINT)
  const canvas = effective('--chat-canvas')
  const codeBlock = effective('--chat-code-block')
  if (!faint || !canvas || !codeBlock) {
    return { ...tokens }
  }
  const surfaces = [painted(canvas), painted(over(codeBlock, canvas))]
  const shown = painted(over(faint, canvas))
  if (surfaces.every((surface) => contrastRatio(shown, surface) >= MINIMUM)) {
    return { ...tokens }
  }
  const fixed = painted(readableOn(shown, surfaces, base === 'light', MINIMUM + 0.05))
  return { ...tokens, [FAINT]: rgbaToHex(fixed) }
}
