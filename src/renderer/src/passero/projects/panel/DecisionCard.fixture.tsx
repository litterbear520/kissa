import { defineFixture, type ComponentFixture } from '@/component-fixtures/component-fixture'
import type { Ask } from '../model'
import { askKey, type AnswerState } from '../home-feedback'
import { useHomeStore, type HomeRoute } from '../store'
import { DecisionCard } from './DecisionCard'
import { chinese, seed } from './prototype-fixture-state'

function card(
  id: string,
  route: HomeRoute,
  ask: Partial<Ask> = {},
  status?: 'done',
  send?: { state: AnswerState; draft?: string }
): ComponentFixture {
  return defineFixture({
    width: 620,
    setup: () => {
      seed({ route })
      const item = useHomeStore.getState().items[id]
      useHomeStore.setState({
        items: {
          ...useHomeStore.getState().items,
          [id]: { ...item, status: status ?? item.status, ask: item.ask && { ...item.ask, ...ask } }
        }
      })
      if (send) {
        const key = askKey(useHomeStore.getState().items[id])
        useHomeStore.setState({
          answerStates: { [key]: send.state },
          drafts: send.draft ? { [key]: send.draft } : {}
        })
      }
    },
    interact: chinese,
    render: () => <CardOf id={id} />
  })
}

function CardOf({ id }: { id: string }): React.JSX.Element {
  const item = useHomeStore((s) => s.items[id])
  return (
    <div className="bg-background p-8 text-foreground">
      <DecisionCard item={item} />
    </div>
  )
}

export const live = card('w11', { kind: 'project', id: 'p1' })
export const routerAsk = card('r4', { kind: 'router' })
export const outsideItsPage = card('w21', { kind: 'router' })
export const picked = card('w11', { kind: 'project', id: 'p1' }, { picked: 1 })
export const ownAnswer = card(
  'w11',
  { kind: 'project', id: 'p1' },
  { picked: 'own', ownAnswer: '先跑公开集，内部录音下周再说' }
)
export const skipped = card('w11', { kind: 'project', id: 'p1' }, { picked: 'own' })
export const resolvedUnpicked = card('w11', { kind: 'project', id: 'p1' }, {}, 'done')
export const sending = card(
  'w11',
  { kind: 'project', id: 'p1' },
  { picked: 'own', ownAnswer: '先跑公开集，内部录音下周再说' },
  undefined,
  { state: 'sending' }
)
export const notSent = card('w11', { kind: 'project', id: 'p1' }, {}, undefined, {
  state: 'failed',
  draft: '先跑公开集，内部录音下周再说'
})
