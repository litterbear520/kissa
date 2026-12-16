import { defineFixture } from '@/component-fixtures/component-fixture'
import { RouterEmptyState } from './RouterEmptyState'
import { PROTOTYPE_REPOS, showInChinese } from '../fixtures/fixture-seed'

function setup(initialPick: React.ComponentProps<typeof RouterEmptyState>['initialPick']) {
  return defineFixture({
    width: 1160,
    store: { repos: PROTOTYPE_REPOS },
    interact: showInChinese,
    render: () => (
      <div className="flex h-[860px] bg-background">
        <RouterEmptyState initialPick={initialPick} />
      </div>
    )
  })
}

export const empty = setup(null)

export const existingRepo = setup({ kind: 'existing', repoId: 'repo-0' })

export const newRepo = setup({ kind: 'new' })
