import { describe, expect, it } from 'vitest'
import { arrangeBotPageTabs, moveBotPageTab } from './bot-page-tab-order'

const oldSidebarOrder = ['bot-chats', 'plugin:x', 'explorer', 'bot-activity', 'bot-connectors']

describe('bot page tab order', () => {
  it('shows the prototype order when nothing was saved', () => {
    expect(
      arrangeBotPageTabs(
        ['bot-activity', 'bot-chats', 'bot-people', 'bot-connectors', 'explorer'],
        []
      )
    ).toEqual(['bot-activity', 'bot-chats', 'bot-people', 'bot-connectors', 'explorer'])
  })

  it('applies an order saved in the old sidebar and slots in a newly shown tab', () => {
    expect(
      arrangeBotPageTabs(
        ['bot-activity', 'bot-chats', 'bot-connectors', 'explorer'],
        oldSidebarOrder
      )
    ).toEqual(['bot-chats', 'explorer', 'bot-activity', 'bot-connectors'])
    expect(
      arrangeBotPageTabs(
        ['bot-activity', 'bot-chats', 'bot-people', 'bot-connectors', 'explorer'],
        oldSidebarOrder
      )
    ).toEqual(['bot-chats', 'bot-people', 'explorer', 'bot-activity', 'bot-connectors'])
  })

  it('moves a bot tab without moving the plugin tab saved in the same list', () => {
    expect(
      moveBotPageTab(
        oldSidebarOrder,
        ['bot-chats', 'explorer', 'bot-activity', 'bot-connectors'],
        'bot-activity',
        'bot-chats'
      )
    ).toEqual(['bot-activity', 'plugin:x', 'bot-chats', 'explorer', 'bot-connectors'])
  })
})
