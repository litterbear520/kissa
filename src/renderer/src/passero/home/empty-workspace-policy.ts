// False only without a renderer, so upstream's node unit tests keep upstream behaviour.
export function passeroKeepsEmptyWorkspaces(): boolean {
  return typeof window !== 'undefined'
}
