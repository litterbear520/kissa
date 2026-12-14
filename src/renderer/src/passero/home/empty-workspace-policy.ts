/** Desktop shows the new chat page in an empty workspace instead of opening a terminal or chat
 *  there, or leaving it. Paired web clients (isWebClient) keep the host's behavior, which their tab sync mirrors. */
export function passeroKeepsEmptyWorkspaces(): boolean {
  return typeof window !== 'undefined' && !Reflect.get(window, '__ORCA_WEB_CLIENT__')
}
