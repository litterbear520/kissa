import type React from 'react'
import { ProjectsPage } from './pages/ProjectsPage'
import { RouterEmptyState } from './pages/RouterEmptyState'
import { HomeDialogs } from './pages/HomeDialogs'
import { useHomeStore } from './store'

/** Passero: the Projects list and the Router's first-run setup cover the workspace area; dialogs float above all. */
export function HomePageHost(): React.JSX.Element {
  const route = useHomeStore((s) => s.route)
  const hasRouter = useHomeStore((s) => s.router?.session != null)
  const page =
    route?.kind === 'projects' ? (
      <ProjectsPage />
    ) : route?.kind === 'router' && !hasRouter ? (
      <RouterEmptyState />
    ) : null
  return (
    <>
      {page ? (
        <div className="absolute inset-0 z-30 flex min-h-0 flex-col overflow-auto bg-background scrollbar-sleek">
          {page}
        </div>
      ) : null}
      <HomeDialogs />
    </>
  )
}
