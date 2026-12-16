import { defineFixture } from '@/component-fixtures/component-fixture'
import { useHomeStore } from '../store'
import { ProjectsPage } from './ProjectsPage'
import { seedPrototype, showInChinese } from '../fixtures/fixture-seed'

function page(setup: () => void) {
  return defineFixture({
    width: 1160,
    setup: () => {
      seedPrototype()
      setup()
    },
    interact: showInChinese,
    render: () => (
      <div className="flex h-[860px] bg-background">
        <ProjectsPage />
      </div>
    )
  })
}

export const active = page(() => useHomeStore.setState({ showArchived: false }))

export const archived = page(() =>
  useHomeStore.setState((s) => ({
    showArchived: true,
    projects: s.projects.map((p) => (p.id === 'p2' ? { ...p, archived: true } : p))
  }))
)

export const archivedEmpty = page(() => useHomeStore.setState({ showArchived: true }))

export const guide = page(() => useHomeStore.setState({ projects: [], showArchived: false }))

export const onlyArchived = page(() =>
  useHomeStore.setState((s) => ({
    showArchived: false,
    projects: s.projects.map((p) => ({ ...p, archived: true }))
  }))
)
