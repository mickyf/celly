import type { TFunction } from 'i18next'
import type { BreadcrumbItem } from '../components/Breadcrumb'

/** Search params that remember that a wine was opened from its winery. */
export interface WineContext {
  from?: string
  wineryId?: string
  wineryName?: string
}

export function parseWineContext(search: Record<string, unknown>): WineContext {
  const text = (value: unknown) => (typeof value === 'string' ? value : undefined)
  return {
    from: text(search.from),
    wineryId: text(search.wineryId),
    wineryName: text(search.wineryName),
  }
}

/** Path to a wine, or with `current` to a page below it. */
export function wineBreadcrumbs(
  t: TFunction,
  wine: { id: string; name: string } | undefined,
  { from, wineryId, wineryName }: WineContext,
  current?: string,
): BreadcrumbItem[] {
  const fromWinery = from === 'winery' && wineryId && wineryName
  return [
    { label: t('common:breadcrumbs.home'), to: '/' },
    ...(fromWinery
      ? [
          { label: t('common:breadcrumbs.wineries'), to: '/wineries' },
          { label: wineryName, to: `/wineries/${wineryId}` },
        ]
      : [{ label: t('common:breadcrumbs.myWines'), to: '/wines' }]),
    {
      label: wine?.name ?? '…',
      ...(wine && current && {
        to: `/wines/${wine.id}`,
        search: fromWinery ? { from, wineryId, wineryName } : undefined,
      }),
    },
    ...(current ? [{ label: current }] : []),
  ]
}
