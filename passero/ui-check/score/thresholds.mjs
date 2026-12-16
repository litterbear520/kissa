// The pass rules of the three checks, frozen before any app fix. An app fix never edits score/ or the drivers' rules;
// every run prints this file's git hash and the last commit that touched score/, so a later edit shows.
export const LOOK = {
  /** Every paired screen's whole-image SSIM must be at least this. */
  wholeMin: 0.85,
  /** Every paired screen's worst tile SSIM must be at least this. */
  tileMin: 0.7,
  /** The app shot must match its own prototype at least as well as any other prototype screen (25 left out). */
  ownScreenGuard: true
}
export const GRAY_TEXT_MAX = 0
export const DEAD_CONTROLS_MAX = 0
/**
 * Upstream controls that do nothing only in the audited state. One is excluded only when the same run shows it
 * acting in another state: `reveal` scrolls the sidebar away first, `dblclick` uses the pane title's rename gesture.
 * `name` is exact; `template` is the exact i18n template, its {{value}} standing for the pane's name.
 */
export const STATE_DEPENDENT = [
  { name: '显示当前项', gesture: 'reveal' },
  { template: '编辑窗格标题：{{value0}}', gesture: 'dblclick' }
]
