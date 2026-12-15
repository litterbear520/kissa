import { describe, expect, it } from 'vitest'
import { reconcilePluginTabPins } from './plugin-tab-pins'

describe('reconcilePluginTabPins', () => {
  it('starts a new plugin tab unpinned and keeps the pin the user gave a seen one', () => {
    expect(
      reconcilePluginTabPins({
        pluginIds: ['plugin:fleet/monitor', 'plugin:ports/forward'],
        seen: ['plugin:fleet/monitor'],
        hidden: []
      })
    ).toEqual({
      seen: ['plugin:fleet/monitor', 'plugin:ports/forward'],
      hidden: ['plugin:ports/forward']
    })
  })

  it('changes nothing once every plugin tab has been seen', () => {
    expect(
      reconcilePluginTabPins({
        pluginIds: ['plugin:fleet/monitor'],
        seen: ['plugin:fleet/monitor'],
        hidden: []
      })
    ).toBeNull()
  })

  it('does not list an already hidden tab twice', () => {
    expect(
      reconcilePluginTabPins({
        pluginIds: ['plugin:fleet/monitor'],
        seen: [],
        hidden: ['plugin:fleet/monitor']
      })
    ).toEqual({ seen: ['plugin:fleet/monitor'], hidden: ['plugin:fleet/monitor'] })
  })
})
