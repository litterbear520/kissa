// The pass rules of the three checks. Fixed before any app fix; an app fix never edits this file.
export const LOOK = {
  /** Every paired screen's whole-image SSIM must be at least this. null: not set yet, the check fails. */
  wholeMin: null,
  /** Every paired screen's worst tile SSIM must be at least this. null: not set yet, the check fails. */
  tileMin: null
}
export const GRAY_TEXT_MAX = 0
export const DEAD_CONTROLS_MAX = 0
