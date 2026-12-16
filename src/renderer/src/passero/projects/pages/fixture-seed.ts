import { i18n, loadRendererUiLanguage } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import type { Repo } from '../../../../../shared/repository/repo-types'
import { loadPrototypeSeed } from '../prototype-seed'

// The prototype's five repositories, as the app store lists registered repos.
export const PROTOTYPE_REPOS: Repo[] = [
  'super-agent',
  'passero',
  'cst-ros',
  'littlebear-api',
  'Blog'
].map((name, i) => ({
  id: `repo-${i}`,
  path: `/home/me/${name}`,
  displayName: name,
  badgeColor: '',
  addedAt: i
}))

/** Seeds the home store with the prototype's data; fixtures then shape the state they show. */
export function seedPrototype(): void {
  loadPrototypeSeed(new Date(2026, 11, 16, 15, 0).getTime())
}

/** The prototype is in Chinese, so fixtures switch the UI language before the capture. */
export async function showInChinese(): Promise<void> {
  await loadRendererUiLanguage('zh')
  useAppStore.setState(({ settings }) =>
    settings ? { settings: { ...settings, uiLanguage: 'zh' } } : {}
  )
  await i18n.changeLanguage('zh')
}
