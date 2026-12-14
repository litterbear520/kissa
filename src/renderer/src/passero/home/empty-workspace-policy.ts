export function passeroKeepsEmptyWorkspaces(): boolean {
  return typeof window !== 'undefined' && !Reflect.get(window, '__ORCA_WEB_CLIENT__')
}
