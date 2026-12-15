import { useAppStore } from '@/store'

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
