import { expect, it, vi } from 'vitest'
import i18n from '../i18n/config'

const show = vi.fn()
vi.mock('@mantine/notifications', () => ({ notifications: { show: (...args: unknown[]) => show(...args) } }))

import { showSuccess } from './showSuccess'

const sources = import.meta.glob<string>(['../hooks/*.ts', '../components/*.tsx', '../routes/**/*.tsx'], {
  query: '?raw',
  import: 'default',
  eager: true,
})
const keys = Object.values(sources).flatMap((source) =>
  [...source.matchAll(/showSuccess\(\s*t,\s*'([^']+)'/g)].map((match) => match[1]),
)

it('shows title and message', async () => {
  await i18n.changeLanguage('en')
  showSuccess(i18n.t, 'wines:notifications.wineAdded')
  expect(show).toHaveBeenCalledWith(expect.objectContaining({ color: 'green', title: 'Wine added' }))
})

it('is only used with texts that exist in both languages', () => {
  expect(keys.length).toBeGreaterThan(10)
  const missing = ['en', 'de-CH'].flatMap((lng) =>
    keys.flatMap((key) =>
      ['title', 'message']
        .filter((part) => !i18n.exists(`${key}.${part}`, { lng, fallbackLng: [], count: 1 } as never))
        .map((part) => `${lng} ${key}.${part}`),
    ),
  )
  expect(missing).toEqual([])
})
