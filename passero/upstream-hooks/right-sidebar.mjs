export const HOOKS = [
  {
    file: 'src/renderer/src/App.tsx',
    contains: [
      "import { installRightSidebarClosedOnce } from './passero/right-sidebar/right-sidebar-closed-once'",
      'const disposeRightSidebarClosedOnce = installRightSidebarClosedOnce()'
    ],
    why: 'Passero opens with the right sidebar closed. installRightSidebarClosedOnce closes it once for profiles saved while the old default kept it open, then remembers that in localStorage so the user can open it again.',
    onConflict:
      "Keep upstream's version, then put the import back after the app-rail-removal import and call installRightSidebarClosedOnce() once at module level next to installAppRailRemoval, keeping its dispose for hot reload."
  },
  {
    file: 'src/shared/orca-profiles/constants.ts',
    contains: ['rightSidebarOpen: false,', 'rightSidebarWidth: 300,'],
    why: "New profiles start with the right sidebar closed and, once opened, at the prototype's 300 px width.",
    onConflict:
      "Keep upstream's version, then set rightSidebarOpen to false and rightSidebarWidth to 300 in getDefaultUIState."
  },
  {
    file: 'src/renderer/src/components/right-sidebar/RightSidebar.tsx',
    contains: [
      "import { usePasseroRightSidebarItems } from '@/passero/right-sidebar/use-passero-right-sidebar-items'",
      'visibleItems: upstreamItems,',
      'const availableItems = usePasseroRightSidebarItems(upstreamItems, isBotPage)',
      "import { RightSidebarMoreMenu } from '@/passero/right-sidebar/RightSidebarMoreMenu'",
      'items={hiddenActiveItem ? [hiddenActiveItem] : []}',
      '        measureTabTitle,\n        hasDesktopWindowChrome\n      ),'
    ],
    absent: ['<TopActivityOverflowMenu'],
    why: "Outside bot pages the tabs show as in the prototype: Source Control first with a FileDiff icon and a changed-file count, Explorer as a closed folder, the chat workers tab as people. New plugin tabs start unpinned (in activityBarHidden) until picked from the More menu. The side layout always shows Passero's More menu, so plugins can be pinned there too, and the top strip's overflow math reserves More's width only where More sits inside the measured strip (the Windows and Linux card strip).",
    onConflict:
      "Keep upstream's version, then rename the visibleItems that useRightSidebarActivityItems returns to upstreamItems and pass it through usePasseroRightSidebarItems(upstreamItems, isBotPage) into availableItems, before anything reads availableItems. In the side activity bar render RightSidebarMoreMenu unconditionally where upstream renders TopActivityOverflowMenu for hiddenActiveItem, with items set to the hidden active item or none. Pass hasDesktopWindowChrome as getTopActivityBarLayout's reserveMore argument and drop hiddenActiveItem from that memo's dependencies."
  },
  {
    file: 'src/renderer/src/components/right-sidebar/activity-bar/right-sidebar-top-activity-bar.tsx',
    contains: [
      "import { RightSidebarMoreMenu } from '@/passero/right-sidebar/RightSidebarMoreMenu'",
      '  const overflowMenu = (\n    <RightSidebarMoreMenu',
      '              {overflowMenu}\n              {closeButton}'
    ],
    absent: ['<TopActivityOverflowMenu'],
    why: "Passero's More menu (src/renderer/src/passero/right-sidebar/RightSidebarMoreMenu.tsx) is always in the top strip: it lists overflowed tabs, every plugin tab to pin or unpin, and Manage plugins. On the Mac it sits in the titlebar's right-hand group just left of the sidebar toggle; on Windows and Linux it stays at the end of the card strip.",
    onConflict:
      "Keep upstream's version, then build overflowMenu from RightSidebarMoreMenu with the same props upstream gives TopActivityOverflowMenu and without the overflowItems.length check. In the branch without desktop window chrome, move {overflowMenu} out of the measured strip into the right-hand div, right before {closeButton}; leave it at the end of the card strip in the desktop-chrome branch."
  },
  {
    file: 'src/renderer/src/components/right-sidebar/activity-bar/activity-bar-overflow-menu.test.tsx',
    contains: ["it('focuses the neighbouring overflow item after hiding from the menu'"],
    absent: [
      "it('focuses the neighbouring tab when hiding the last overflowed plugin removes More'"
    ],
    why: "Passero's More menu stays in the top strip with every plugin tab listed, so hiding the last overflowed plugin no longer removes More. The test that expected that is deleted, with the imports only it used.",
    onConflict:
      "Keep upstream's version, then delete the test named in absent again and any import left unused by it."
  },
  {
    file: 'src/renderer/src/i18n/locales/en.json',
    contains: [
      '"rightSidebar": {',
      '"removeFromTabBar": "Remove from tab bar"',
      '"managePlugins": "Manage plugins…"'
    ],
    why: 'Strings for the Passero right sidebar (passero.rightSidebar.*): the changed-file count, the Plugins section, Remove from tab bar and Manage plugins in the More menu.',
    onConflict:
      "Keep upstream's version, then add passero.rightSidebar back inside the passero block."
  },
  {
    file: 'src/renderer/src/i18n/locales/zh.json',
    contains: [
      '"rightSidebar": {',
      '"removeFromTabBar": "从标签栏移除"',
      '"managePlugins": "管理插件…"'
    ],
    why: 'Chinese strings for the Passero right sidebar (passero.rightSidebar.*).',
    onConflict:
      "Keep upstream's version, then add passero.rightSidebar back inside the passero block."
  },
  {
    file: 'src/renderer/src/i18n/locales/zh-Hant.json',
    contains: ['"rightSidebar": {', '"removeFromTabBar": "從標籤列移除"'],
    why: 'Traditional Chinese strings for the Passero right sidebar (passero.rightSidebar.*).',
    onConflict:
      "Keep upstream's version, then add passero.rightSidebar back inside the passero block."
  },
  {
    file: 'src/renderer/src/i18n/en-runtime-required.json',
    contains: ['"changedFiles_one": "{{count}} changed file"'],
    why: "The right sidebar's changed-file count uses plural keys that i18next cannot rebuild from the call site default, so the runtime English catalog ships them.",
    onConflict:
      "Keep upstream's version, then run pnpm run sync:localization-runtime-catalog to add passero.rightSidebar.changedFiles_one and _other back."
  },
  {
    file: 'src/renderer/src/components/right-sidebar/activity-bar/activity-bar-buttons.tsx',
    contains: [
      'countWhileOpen?: boolean',
      '{item.count && (!active || item.countWhileOpen) && !showLabel ? ('
    ],
    why: 'Source Control keeps its changed-file count while it is open, as in the prototype; other tabs still hide their count while open.',
    onConflict:
      "Keep upstream's version, then add the optional countWhileOpen field to ActivityBarItem and let the icon tab's count badge show while active when countWhileOpen is set."
  }
]
