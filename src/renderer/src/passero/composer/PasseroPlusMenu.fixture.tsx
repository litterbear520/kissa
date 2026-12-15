import { defineFixture } from '../../component-fixtures/component-fixture'
import { PasseroPlusMenu } from './PasseroPlusMenu'

const noop = (): void => {}

const open = (frame: HTMLElement): void => {
  frame
    .querySelector<HTMLButtonElement>('[data-passero-plus-menu]')
    ?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }))
}

export const chatOpen = defineFixture({
  width: 360,
  render: () => (
    <div className="flex h-56 items-end bg-background p-4">
      <PasseroPlusMenu onAttach={noop} workspace={{ run: noop }} />
    </div>
  ),
  interact: open
})

export const folderNoBrowser = defineFixture({
  width: 360,
  render: () => (
    <div className="flex h-56 items-end bg-background p-4">
      <PasseroPlusMenu
        onAttach={noop}
        workspace={{ run: noop, browserDisabled: true, changesDisabled: true }}
      />
    </div>
  ),
  interact: open
})

export const botAttachOnly = defineFixture({
  width: 360,
  render: () => (
    <div className="flex h-32 items-end bg-background p-4">
      <PasseroPlusMenu onAttach={noop} />
    </div>
  ),
  interact: open
})
