import { defineFixture, type ComponentFixture } from '@/component-fixtures/component-fixture'
import type { OwnerKey } from '../model'
import type { HomeRoute } from '../store'
import { DecisionDock } from './DecisionDock'
import { chinese, seed } from './prototype-fixture-state'

function dock(
  route: HomeRoute,
  owner: OwnerKey,
  closedDocks: string[],
  workerId?: string
): ComponentFixture {
  return defineFixture({
    width: 862,
    setup: () => seed({ route, closedDocks }),
    interact: chinese,
    render: () => (
      <div className="flex flex-col bg-background pt-6 text-foreground">
        <DecisionDock owner={owner} workerId={workerId} />
      </div>
    )
  })
}

export const routerFolded = dock({ kind: 'router' }, 'router', ['router'])
export const routerOpen = dock({ kind: 'router' }, 'router', [])
export const projectOpen = dock({ kind: 'project', id: 'p2' }, 'project:p2', [])
export const workerTab = dock({ kind: 'project', id: 'p1' }, 'project:p1', [], 'w11')
