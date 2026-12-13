// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { VirtualItem } from '@tanstack/react-virtual'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'
import HiddenProjectsSectionSurface from '@/components/sidebar/hidden-projects/HiddenProjectsSectionSurface'
import { renderWorktreeSectionHeaderRow } from '@/components/sidebar/worktree-list/rows/SectionHeader'
import type { SectionHeaderRowContext } from '@/components/sidebar/worktree-list/rows/section-header-row-context'
import { useAppStore } from '@/store'
import type { Repo } from '../../../../shared/repository/repo-types'
import type { RepoIcon } from '../../../../shared/repository/appearance/repo-icon'
import type { GroupHeaderRow } from '../../../../shared/sidebar-list/row-types'
import { ProjectFolderIcon } from './ProjectFolderIcon'

afterEach(() => {
  cleanup()
  useAppStore.setState(useAppStore.getInitialState(), true)
})

function makeCtx(collapsedGroups: Set<string>): SectionHeaderRowContext {
  return {
    groupBy: 'repo',
    collapsedGroups,
    workspaceStatuses: [],
    projectGroups: [],
    highlightedRevealRowKey: null,
    dragOverStatus: null,
    pinDragOver: false,
    headerDrag: {
      rootProjectHeaderCountByOccurrenceKey: new Map(),
      rootProjectHeaderSectionEndByKey: new Map(),
      canReorderRepoHeaders: false,
      canReorderProjectGroupHeaders: false,
      rootProjectHeaderKeys: undefined,
      orderedHostIds: [],
      hostDrag: {
        state: { draggingHostId: null, dropIndex: null, dropIndicatorY: null },
        onHandlePointerDown: vi.fn()
      },
      repoDrag: {
        state: { draggingRepoId: null, dropIndex: null, dropIndicatorY: null },
        onHandlePointerDown: vi.fn()
      },
      projectGroupDrag: {
        state: { draggingGroupId: null, dropIndex: null, dropIndicatorY: null },
        onHandlePointerDown: vi.fn()
      },
      sidebarRepoHeaderIdsByBucket: new Map(),
      sidebarProjectGroupHeaderIdsByBucket: new Map(),
      repoHeaderIndexByRepoId: new Map(),
      repoHeaderBucketByRepoId: new Map(),
      projectGroupHeaderIndexByGroupId: new Map(),
      projectGroupHeaderBucketByGroupId: new Map(),
      repoHeaderSectionEndByRepoId: new Map(),
      projectGroupHeaderSectionEndByGroupId: new Map()
    },
    getCachedFolderWorkspacePathStatus: () => null,
    toggleGroupWithScrollAnchor: vi.fn(),
    projectActions: {
      getWorktreeVisibilityDefaults: () => undefined,
      onOpenRepoSettings: vi.fn(),
      onOpenWorktreeVisibility: vi.fn(),
      onCreateGroupFromRepo: vi.fn(),
      onMoveProjectToGroup: vi.fn(),
      onRemoveProjectFromGroup: vi.fn(),
      onRemoveProject: vi.fn(),
      onCreateForRepo: vi.fn()
    },
    onRenameProjectGroup: vi.fn(),
    onDeleteProjectGroup: vi.fn(),
    onCreateFolderWorkspace: vi.fn(),
    onWorkspaceStatusDragOver: vi.fn(),
    onWorkspaceStatusDragLeave: vi.fn(),
    onWorkspacePinDragOver: vi.fn(),
    onWorkspacePinDragLeave: vi.fn(),
    onWorkspaceStatusDrop: vi.fn()
  }
}

const vItem: VirtualItem = { key: 0, index: 0, start: 0, end: 28, size: 28, lane: 0 }

const repo: Repo = {
  id: 'r1',
  path: '/repos/acme-web',
  displayName: 'acme-web',
  badgeColor: '#6366f1',
  addedAt: 0
}

function repoHeader(count: number, repoIcon: RepoIcon | null = null): GroupHeaderRow {
  return {
    type: 'header',
    key: 'repo:r1',
    label: 'acme-web',
    count,
    icon: { kind: 'project' },
    repo: { ...repo, repoIcon }
  }
}

function headerIcons(
  row: GroupHeaderRow,
  state: { collapsed: boolean; hasChildRows: boolean }
): string[] {
  const { container } = render(
    <TooltipProvider>
      {renderWorktreeSectionHeaderRow({
        ctx: makeCtx(new Set(state.collapsed ? [row.key] : [])),
        row,
        vItem,
        isActiveStickyHeader: false,
        hasStickyHost: false,
        stickyPush: null,
        hasHeaderTopSpacing: false,
        collapsibleHeaderKeys: new Set(state.hasChildRows ? [row.key] : []),
        measureVirtualRowElement: vi.fn()
      })}
    </TooltipProvider>
  )
  return [...container.querySelectorAll('svg')].map((svg) => svg.outerHTML)
}

function folderIcon(open: boolean): string {
  return render(<ProjectFolderIcon open={open} />).container.innerHTML
}

describe('project row folder icon', () => {
  it.each([
    { name: 'an expanded project', count: 2, collapsed: false, hasChildRows: true, folder: 'open' },
    {
      name: 'a collapsed project',
      count: 2,
      collapsed: true,
      hasChildRows: true,
      folder: 'closed'
    },
    {
      name: 'an expanded project with only a pending or notice row under it',
      count: 0,
      collapsed: false,
      hasChildRows: true,
      folder: 'open'
    },
    {
      name: 'a project with nothing under it',
      count: 0,
      collapsed: false,
      hasChildRows: false,
      folder: 'closed'
    }
  ])('$name shows the $folder folder', ({ count, folder, ...state }) => {
    const icons = headerIcons(repoHeader(count), state)
    expect(icons).toContain(folderIcon(folder === 'open'))
    expect(icons).not.toContain(folderIcon(folder !== 'open'))
  })

  it.each<RepoIcon>([
    { type: 'emoji', emoji: '🚀' },
    { type: 'letters', text: 'AW' },
    { type: 'image', src: 'data:image/png;base64,iVBORw0KGgo=', source: 'upload' }
  ])('a project with its own $type icon still shows the folder', (repoIcon) => {
    const icons = headerIcons(repoHeader(2, repoIcon), { collapsed: false, hasChildRows: true })
    expect(icons).toContain(folderIcon(true))
    expect(screen.queryByText('🚀')).toBeNull()
    expect(screen.queryByText('AW')).toBeNull()
    expect(document.querySelector('img')).toBeNull()
  })

  it('a project group header keeps its own icon', () => {
    const row: GroupHeaderRow = {
      type: 'header',
      key: 'group:g1',
      label: 'clients',
      count: 2,
      icon: { kind: 'project' },
      projectGroup: {
        id: 'g1',
        name: 'clients',
        parentPath: '/repos/clients',
        parentGroupId: null,
        createdFrom: 'folder-scan',
        tabOrder: 0,
        isCollapsed: false,
        color: null,
        createdAt: 0,
        updatedAt: 0
      }
    }
    const icons = headerIcons(row, { collapsed: false, hasChildRows: true })
    expect(icons.some((icon) => icon.includes('lucide-folder-tree'))).toBe(true)
    expect(icons).not.toContain(folderIcon(true))
    expect(icons).not.toContain(folderIcon(false))
  })

  it('a hidden project shows a closed folder instead of its mark', () => {
    useAppStore.setState({ repos: [{ ...repo, hiddenAt: 1 }] })
    render(
      <TooltipProvider>
        <HiddenProjectsSectionSurface />
      </TooltipProvider>
    )
    fireEvent.click(screen.getByRole('button', { expanded: false }))
    const row = screen.getByTestId('hidden-project')
    expect(row.firstElementChild?.outerHTML).toBe(folderIcon(false))
  })
})
