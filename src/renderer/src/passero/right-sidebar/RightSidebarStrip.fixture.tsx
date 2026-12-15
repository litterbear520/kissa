import { useState } from 'react'
import { DndContext } from '@dnd-kit/core'
import { SidebarToggleIcon } from '@/components/icons/SidebarToggleIcon'
import { defineFixture } from '@/component-fixtures/component-fixture'
import { translate } from '@/i18n/i18n'
import type { ActiveRightSidebarTab } from '../../../../shared/ui-chrome/ui-chrome-types'
import { getTopActivityBarLayout } from '@/components/right-sidebar/activity-bar/activity-bar-overflow'
import { getDefaultRightSidebarActivityItems } from '@/components/right-sidebar/activity-bar/right-sidebar-default-activity-items'
import { getVisibleRightSidebarActivityItems } from '@/components/right-sidebar/activity-bar/right-sidebar-activity-visibility'
import { RightSidebarTopActivityBar } from '@/components/right-sidebar/activity-bar/right-sidebar-top-activity-bar'
import { RIGHT_SIDEBAR_TOP_ACTIVITY_STRIP_PADDING } from '@/components/right-sidebar/layout/right-sidebar-titlebar-drag-regions'
import { useMeasuredWidth } from '@/components/right-sidebar/layout/right-sidebar-measured-width'
import { usePasseroRightSidebarItems } from './use-passero-right-sidebar-items'

// A git workspace whose focused chat has started workers: Activity joins the strip.
const CHAT_WORKER_ITEMS = getVisibleRightSidebarActivityItems(
  getDefaultRightSidebarActivityItems({
    t: translate,
    explorerShortcut: '⇧⌘E',
    sourceControlShortcut: '⇧⌘G',
    checksShortcut: '',
    portsShortcut: ''
  }),
  {
    isFolder: false,
    isFolderWorkspace: false,
    hasRemoteHost: false,
    isBot: false,
    hasChatWorkers: true
  }
)

function Strip({ activeTab: initialTab }: { activeTab: ActiveRightSidebarTab }): React.JSX.Element {
  const [activeTab, setActiveTab] = useState(initialTab)
  const [stripWidth, setStripWidth] = useState<number | null>(null)
  const stripRef = useMeasuredWidth(setStripWidth)
  const items = usePasseroRightSidebarItems(CHAT_WORKER_ITEMS, false)
  return (
    <DndContext>
      <div className="bg-app-canvas text-foreground" style={{ width: 300 }}>
        <RightSidebarTopActivityBar
          hasDesktopWindowChrome={false}
          topActivityStripRef={stripRef}
          topActivityLayout={getTopActivityBarLayout(
            items,
            stripWidth,
            activeTab,
            RIGHT_SIDEBAR_TOP_ACTIVITY_STRIP_PADDING
          )}
          effectiveTab={activeTab}
          onSelectTab={setActiveTab}
          checksStatus={null}
          closeButton={
            <button type="button" className="sidebar-toggle mr-1" aria-label="Toggle right sidebar">
              <SidebarToggleIcon side="right" size={16} />
            </button>
          }
          activityBarPosition="top"
          onChangeActivityBarPosition={() => {}}
          arrangementItems={items}
        />
      </div>
    </DndContext>
  )
}

export const chatWorkersActivityOpen = defineFixture({
  width: 300,
  render: () => <Strip activeTab="bot-activity" />
})
