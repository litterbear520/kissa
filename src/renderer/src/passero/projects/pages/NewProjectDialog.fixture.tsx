import { defineFixture } from '@/component-fixtures/component-fixture'
import { openNewProjectDialog } from '../dialog-requests'
import type { NewProjectPrefill } from '../store'
import { HomeDialogs } from './HomeDialogs'
import { PROTOTYPE_REPOS, seedPrototype, showInChinese } from '../fixtures/fixture-seed'

function dialog(prefill?: NewProjectPrefill) {
  return defineFixture({
    width: 1280,
    store: { repos: PROTOTYPE_REPOS },
    setup: () => {
      seedPrototype()
      openNewProjectDialog(prefill)
    },
    interact: showInChinese,
    render: () => <HomeDialogs />
  })
}

export const empty = dialog()

// The Router's "open as Project" flow.
export const fromRouter = dialog({
  name: '小熊API 对账',
  goal: '每天对一次充值和支付回调，有异常时查清原因，同样的问题不再从头查。',
  repos: ['littlebear-api'],
  glyph: 'coin',
  moveWorkerId: 'r2'
})
