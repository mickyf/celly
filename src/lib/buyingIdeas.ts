import { getPriceLevel, isPriceLevel, type PriceLevel } from '../constants/priceLevels'
import { isWineType, type WineType } from '../constants/wineTypes'
import type { Tables } from '../types/database'

export const BUYING_MODES = ['refill', 'discover'] as const
export type BuyingMode = (typeof BUYING_MODES)[number]

/** Enough to get new ideas a few times without ruling out everything sensible. */
const MAX_AVOIDED = 12
const MAX_JUDGED = 30
const DISLIKED_UP_TO = 2

const VERDICTS = ['interested', 'done', 'rejected'] as const
/** `interested` is on the wish list, `done` was on it. */
export type Verdict = (typeof VERDICTS)[number]

export interface BuyingIdea {
  /** Null while it isn't saved; it then can't be judged. */
  id: string | null
  wine: string
  explanation: string
  /** Set if the idea is to buy this wine again; the numbers are from that day. */
  known: { wineId: string; left: number; drunk: number; rating: number | null } | null
  verdict: Verdict | null
  note: string
}

/** What the user wants to buy; an empty list means anything. */
export interface BuyingWish {
  wineTypes: WineType[]
  priceLevels: PriceLevel[]
}

export const isAnyWine = ({ wineTypes, priceLevels }: BuyingWish) =>
  wineTypes.length === 0 && priceLevels.length === 0

/** `chat` and `manual` are single wines the user put on the wish list in the chat or by hand. */
const REQUEST_MODES = [...BUYING_MODES, 'chat', 'manual'] as const
export type RequestMode = (typeof REQUEST_MODES)[number]

/** One question to Claude with its ideas, or a single wine, see `RequestMode`. */
export interface BuyingRequest {
  /** Null while it isn't saved. */
  id: string | null
  mode: RequestMode
  wish: BuyingWish
  createdAt: number
  ideas: BuyingIdea[]
}

type Row = Omit<Tables<'buying_ideas'>, 'user_id'>

/** Groups the rows by request, keeping their order. */
export function requestsFromRows(rows: Row[]): BuyingRequest[] {
  const requests = new Map<string, BuyingRequest>()
  for (const row of rows) {
    let request = requests.get(row.request_id)
    if (!request) {
      request = {
        id: row.request_id,
        mode: REQUEST_MODES.find((mode) => mode === row.mode) ?? 'refill',
        wish: {
          wineTypes: row.wine_types.filter(isWineType),
          priceLevels: row.price_levels.filter(isPriceLevel),
        },
        createdAt: Date.parse(row.created_at),
        ideas: [],
      }
      requests.set(row.request_id, request)
    }
    request.ideas.push({
      id: row.id,
      wine: row.wine,
      explanation: row.explanation,
      // Written by this app, see withNumbers().
      known: row.known as BuyingIdea['known'],
      verdict: VERDICTS.find((verdict) => verdict === row.verdict) ?? null,
      note: row.note,
    })
  }
  return [...requests.values()]
}

/** Whether it came from a question on the buying page and belongs to the history there. */
export const isAnswer = <T extends { mode: RequestMode }>(entry: T): entry is T & { mode: BuyingMode } =>
  entry.mode === 'refill' || entry.mode === 'discover'

export type WishListItem = BuyingIdea & {
  id: string
  verdict: 'interested' | 'done'
  requestId: string
  mode: RequestMode
  createdAt: number
}

/** The wines to buy, or those ticked off; newest first. */
export function toWishList(requests: BuyingRequest[], verdict: WishListItem['verdict'] = 'interested'): WishListItem[] {
  return requests
    .flatMap(({ id: requestId, mode, createdAt, ideas }) =>
      ideas.flatMap((idea) =>
        idea.id !== null && requestId !== null && idea.verdict === verdict
          ? [{ ...idea, id: idea.id, verdict, requestId, mode, createdAt }]
          : [],
      ),
    )
    .sort((a, b) => b.createdAt - a.createdAt)
}

/** What Claude should know about earlier ideas, newest first. */
export function toFeedback(requests: BuyingRequest[]) {
  const ideas = requests.flatMap((request) => request.ideas)
  const pick = (wanted: (verdict: Verdict | null) => boolean, max: number) => [
    ...new Set(
      ideas
        .filter((idea) => wanted(idea.verdict))
        .map(({ wine, note }) => (note ? `${wine}: ${note}` : wine)),
    ),
  ].slice(0, max)
  return {
    interested: pick((verdict) => verdict === 'interested' || verdict === 'done', MAX_JUDGED),
    rejected: pick((verdict) => verdict === 'rejected', MAX_JUDGED),
    avoid: pick((verdict) => verdict === null, MAX_AVOIDED),
  }
}

type Wine = Pick<
  Tables<'wines'>,
  'id' | 'name' | 'vintage' | 'wine_type' | 'grapes' | 'quantity' | 'winery_id' | 'price' | 'region'
>

interface BuyingSources {
  wines: Wine[]
  wineries: Pick<Tables<'wineries'>, 'id' | 'name' | 'country_code'>[]
  /** Withdrawals of the last year only. */
  withdrawals: Pick<Tables<'stock_movements'>, 'wine_id' | 'quantity'>[]
  /** Newest first. */
  tastingNotes: Pick<Tables<'tasting_notes'>, 'wine_id' | 'rating'>[]
}

interface WineSummary {
  wineId: string
  left: number
  drunk: number
  rating: number | null
  type: string | null
  price: number | null
  line: string
}

/** Counts stock and consumption, so that Claude doesn't have to. Drunk most comes first. */
export function toBuyingData({ wines, wineries, withdrawals, tastingNotes }: BuyingSources) {
  const wineryById = new Map(wineries.map((winery) => [winery.id, winery]))
  const drunkById = new Map<string, number>()
  for (const { wine_id, quantity } of withdrawals) {
    drunkById.set(wine_id, (drunkById.get(wine_id) ?? 0) + quantity)
  }
  const ratingById = new Map<string, number>()
  for (const { wine_id, rating } of tastingNotes) {
    if (rating !== null && !ratingById.has(wine_id)) ratingById.set(wine_id, rating)
  }

  const types = new Map<string, { left: number; drunk: number }>()
  const summaries: WineSummary[] = []
  for (const wine of wines) {
    const left = wine.quantity ?? 0
    const drunk = drunkById.get(wine.id) ?? 0
    const rating = ratingById.get(wine.id) ?? null
    // Finished long ago and never rated: says nothing about today.
    if (left === 0 && drunk === 0 && rating === null) continue

    const type = types.get(wine.wine_type ?? 'unknown type') ?? { left: 0, drunk: 0 }
    types.set(wine.wine_type ?? 'unknown type', { left: type.left + left, drunk: type.drunk + drunk })

    const winery = wine.winery_id ? wineryById.get(wine.winery_id) : undefined
    const facts = [wine.wine_type, wine.grapes.join('/'), wine.region, winery?.name, winery?.country_code]
      .filter(Boolean)
      .join(', ')
    summaries.push({
      wineId: wine.id,
      left,
      drunk,
      rating,
      type: wine.wine_type,
      price: wine.price,
      line:
        `${wine.name}${wine.vintage ? ` ${wine.vintage}` : ''}${facts && ` (${facts})`}: ` +
        `${describe({ left, drunk })}, ${rating === null ? 'not rated' : `rated ${rating}/5`}` +
        (wine.price ? `, CHF ${wine.price}` : ''),
    })
  }

  return {
    summaries: summaries.sort((a, b) => b.drunk - a.drunk || b.left - a.left),
    types: [...types].map(([type, counts]) => `${type}: ${describe(counts)}`),
  }
}

function describe({ left, drunk }: { left: number; drunk: number }): string {
  return `${left} left, ${drunk} drunk in the last 12 months`
}

/**
 * Adds the counted numbers to Claude's ideas and drops known wines that the user didn't
 * like or that miss the wish, in case Claude suggests one anyway.
 */
export function withNumbers(
  ideas: { wine: string; explanation: string; wineIndex: number | null }[],
  summaries: WineSummary[],
  { wineTypes, priceLevels }: BuyingWish,
): BuyingIdea[] {
  return ideas.flatMap<BuyingIdea>(({ wineIndex, wine, explanation }) => {
    const idea = { id: null, wine, explanation, verdict: null, note: '' }
    const summary = wineIndex === null ? undefined : summaries[wineIndex]
    if (!summary) return [{ ...idea, known: null }]
    const { wineId, left, drunk, rating, type, price } = summary
    if (rating !== null && rating <= DISLIKED_UP_TO) return []
    if (wineTypes.length > 0 && isWineType(type) && !wineTypes.includes(type)) return []
    if (priceLevels.length > 0 && price && !priceLevels.includes(getPriceLevel(price))) return []
    return [{ ...idea, known: { wineId, left, drunk, rating } }]
  })
}
