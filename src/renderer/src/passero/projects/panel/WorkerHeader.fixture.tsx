import { defineFixture, type ComponentFixture } from '@/component-fixtures/component-fixture'
import { useHomeStore, type HomeRoute } from '../store'
import { chinese, seed } from './prototype-fixture-state'
import { WorkerHeader } from './WorkerHeader'

function header(id: string, route: HomeRoute): ComponentFixture {
  return defineFixture({
    width: 862,
    setup: () => seed({ route }),
    interact: chinese,
    render: () => <HeaderOf id={id} />
  })
}

function HeaderOf({ id }: { id: string }): React.JSX.Element {
  const item = useHomeStore((s) => s.items[id])
  return (
    <div className="bg-background text-foreground">
      <WorkerHeader item={item} />
    </div>
  )
}

export const decide = header('w11', { kind: 'project', id: 'p1' })
export const running = header('w22', { kind: 'project', id: 'p2' })
export const routerAsk = header('r4', { kind: 'router' })
