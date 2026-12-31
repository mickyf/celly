import type { Json } from '../types/database'

/** Mirrors `PriceSource` in the claude-proxy function; stored in `wines.price_source`. */
export interface PriceSource {
  url: string
  title: string
  note: string
  originalPrice: number
  originalCurrency: string
  /** The price also stands in the page's own product data. */
  verified: boolean
  searchedAt: string
}

/** The column is free-form JSON, and the URL ends up in a link. */
export function parsePriceSource(value: Json | undefined): PriceSource | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const { url, title, note, originalPrice, originalCurrency, verified, searchedAt } = value
  if (typeof url !== 'string' || !url.startsWith('https://')) return null
  if (typeof originalPrice !== 'number' || typeof originalCurrency !== 'string') return null
  return {
    url,
    title: typeof title === 'string' ? title : '',
    note: typeof note === 'string' ? note : '',
    originalPrice,
    originalCurrency,
    verified: verified === true,
    searchedAt: typeof searchedAt === 'string' ? searchedAt : '',
  }
}

export function getSourceHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}
