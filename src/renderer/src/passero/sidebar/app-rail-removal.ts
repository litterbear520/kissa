import { useAppStore } from '@/store'

/** Passero has no app rail. A profile that saved it on (new Orca profiles start on) reads as off, so Tasks,
 *  Automations, Activity and Plugins stay where Orca puts them without the rail. */
export function installAppRailRemoval(): () => void {
  const turnOff = (): void => {
    const settings = useAppStore.getState().settings
    if (settings?.experimentalAppRail === true) {
      useAppStore.setState({ settings: { ...settings, experimentalAppRail: false } })
    }
  }
  turnOff()
  return useAppStore.subscribe(turnOff)
}
