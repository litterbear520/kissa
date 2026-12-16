import { i18n, loadRendererUiLanguage } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import type { Repo } from '../../../../../shared/repository/repo-types'
import { loadPrototypeSeed } from './prototype-seed'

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

export function seedPrototype(): void {
  loadPrototypeSeed()
}

export async function showInChinese(): Promise<void> {
  await loadRendererUiLanguage('zh')
  useAppStore.setState(({ settings }) =>
    settings ? { settings: { ...settings, uiLanguage: 'zh' } } : {}
  )
  await i18n.changeLanguage('zh')
}
