import type { BuyingMode } from './buyingIdeas'
import * as Sentry from '@sentry/react'
import type { WineType } from '../constants/wineTypes'
import type { PriceLevel } from '../constants/priceLevels'
import type { PairingWine } from './pairableWines'
import type { PriceSource } from './priceSource'
import { supabase } from './supabase'

// Telemetry label only — the real model is chosen server-side in the claude-proxy Edge Function.
const CLAUDE_MODEL = 'claude-sonnet-5-6'
const PAIRING_MODEL = 'claude-opus-5-6'

export interface PairingRecommendation {
  wineId: string
  wineName: string
  vintage: number | null
  grapes: string[]
  rank: number
  pairingScore: number
  explanation: string
}

/** A style to buy, given when nothing in the cellar suits the dish well. */
export interface PurchaseSuggestion {
  wine: string
  explanation: string
}

export interface PairingResponse {
  recommendations: PairingRecommendation[]
  purchaseSuggestions?: PurchaseSuggestion[]
}

export interface WineEnrichmentData {
  name?: string
  grapes?: string[]
  wineType?: WineType
  vintage?: number
  region?: string
  /** Relative to the vintage, see `src/lib/drinkWindow.ts`. */
  aging?: {
    drinkFromYears: number
    drinkWindowYears: number
  }
  winery?: {
    name: string
    countryCode: string // ISO 3166-1 alpha-2
    matchedExistingId?: string // ID of existing winery if matched
  }
  foodPairings?: string
  confidence: 'high' | 'medium' | 'low'
  explanation: string
}

export interface WineryEnrichmentData {
  countryCode: string
  confidence: 'high' | 'medium' | 'low'
  explanation: string
}

export interface WineEnrichmentResponse {
  enrichmentData: WineEnrichmentData | null
  error?: string
}

export interface WineryEnrichmentResponse {
  enrichmentData: WineryEnrichmentData | null
  error?: string
}

interface FoodPairingRequest {
  type: 'food-pairing'
  menu: string
  availableWines: PairingWine[]
  wineTypes: WineType[]
  priceLevels: PriceLevel[]
  /** 4 stands for four or more. */
  bottles: number
  tasteProfile: string | null
  language: 'en' | 'de-CH'
}

interface WineEnrichmentRequest {
  type: 'wine-enrichment'
  wineName: string
  existingVintage?: number | null
}

interface WineEnrichmentFromImageRequest {
  type: 'wine-enrichment-from-image'
  base64Image: string
  imageMediaType: string
}

interface WineryEnrichmentRequest {
  type: 'winery-enrichment'
  wineryName: string
}

export type OrderDocumentMediaType =
  | 'application/pdf'
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'image/gif'

const ORDER_DOCUMENT_MEDIA_TYPES: readonly OrderDocumentMediaType[] = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]

interface OrderParseRequest {
  type: 'parse-order-document'
  base64File: string
  mediaType: OrderDocumentMediaType
}

export interface ParsedWine {
  name: string
  wineType: WineType | null
  vintage: number | null
  quantity: number | null
  price: number | null
  bottleSize: string | null
  winery: { name: string; countryCode: string } | null
}

export interface OrderParseResponse {
  wines: ParsedWine[]
  explanation: string
}

export interface OfferImage {
  base64: string
  mediaType: string
  /** The page the picture was found on. */
  pageUrl: string
}

/** What a web search found for a wine. Either part can be missing. */
export interface WineOffer {
  offer: { price: number; source: PriceSource } | null
  image: OfferImage | null
}

interface FindOfferRequest {
  type: 'find-offer'
  wineName: string
  vintage: number | null
  wineryName: string | null
  bottleSize: string | null
  wantImage: boolean
  language: 'en' | 'de-CH'
}

interface TasteProfileRequest {
  type: 'taste-profile'
  currentProfile: string | null
  drunk: string[]
  cellar: string[]
  tastings: string[]
  pairingRatings: string[]
  language: 'en' | 'de-CH'
}

interface BuyingIdeasRequest {
  type: 'buying-ideas'
  mode: BuyingMode
  wines: string[]
  types: string[]
  tasteProfile: string | null
  /** Earlier ideas by what the user thought of them. */
  interested: string[]
  rejected: string[]
  avoid: string[]
  wineTypes: WineType[]
  priceLevels: PriceLevel[]
  language: 'en' | 'de-CH'
}

interface FindRegionsRequest {
  type: 'find-regions'
  wines: string[]
  known: string[]
}

interface RateVintagesRequest {
  type: 'rate-vintages'
  region: string
  country: string | null
  vintages: number[]
  language: 'en' | 'de-CH'
}

async function callClaudeProxy<T>(
  request: FoodPairingRequest | WineEnrichmentRequest | WineEnrichmentFromImageRequest | WineryEnrichmentRequest | OrderParseRequest | FindOfferRequest | TasteProfileRequest | BuyingIdeasRequest | FindRegionsRequest | RateVintagesRequest
): Promise<T> {
  // Use Supabase's built-in functions.invoke() method
  // This automatically includes the auth token from the current session
  const { data, error } = await supabase.functions.invoke('claude-proxy', {
    body: request,
  })

  if (error) {
    Sentry.captureException(error, { tags: { source: 'claude-proxy' } })
    throw new Error(error.message || 'Failed to call Claude API proxy')
  }

  if (!data) {
    throw new Error('No data returned from Claude API proxy')
  }

  return data as T
}

export async function getFoodPairing({
  menu,
  availableWines,
  language,
  ...preferences
}: Omit<FoodPairingRequest, 'type'>): Promise<PairingResponse> {
  // Start Sentry span for performance tracking
  return Sentry.startSpan(
    {
      name: 'claude.getFoodPairing',
      op: 'ai.request',
      attributes: {
        'ai.model': PAIRING_MODEL,
        'ai.request.wines_count': availableWines.length,
        'ai.request.language': language,
        'ai.request.menu_length': menu.length,
      },
    },
    async (span) => {
      try {
        // Add breadcrumb for API call
        Sentry.addBreadcrumb({
          category: 'ai.request',
          message: 'Requesting food pairing from Claude',
          level: 'info',
          data: {
            winesCount: availableWines.length,
            menuLength: menu.length,
            language,
          },
        })

        const request: FoodPairingRequest = {
          type: 'food-pairing',
          menu,
          availableWines,
          language,
          ...preferences,
        }

        const result = await callClaudeProxy<PairingResponse>(request)

        // Track successful response
        span.setStatus({ code: 1, message: 'ok' })

        Sentry.addBreadcrumb({
          category: 'ai.response',
          message: 'Received food pairing from Claude',
          level: 'info',
        })

        return result
      } catch (error) {
        // Enhanced error tracking with context
        span.setStatus({ code: 2, message: 'error' })

        Sentry.captureException(error, {
          tags: {
            errorType: 'claude_api_error',
            component: 'ClaudeAPI',
            operation: 'getFoodPairing',
          },
          contexts: {
            request: {
              wines_count: availableWines.length,
              menu_length: menu.length,
              language,
            },
          },
        })

        throw error
      }
    }
  )
}

export async function enrichWineData(
  wineName: string,
  existingVintage?: number | null
): Promise<WineEnrichmentResponse> {
  return Sentry.startSpan(
    {
      name: 'claude.enrichWineData',
      op: 'ai.request',
      attributes: {
        'ai.model': CLAUDE_MODEL,
        'ai.request.wine_name': wineName,
        'ai.request.has_vintage': !!existingVintage,
      },
    },
    async (span) => {
      try {
        Sentry.addBreadcrumb({
          category: 'ai.request',
          message: 'Requesting wine enrichment from Claude',
          level: 'info',
          data: {
            wineName,
            hasVintage: !!existingVintage,
          },
        })

        const request: WineEnrichmentRequest = {
          type: 'wine-enrichment',
          wineName,
          existingVintage,
        }

        const result = await callClaudeProxy<WineEnrichmentResponse>(request)

        // Track successful response
        span.setStatus({ code: 1, message: 'ok' })

        Sentry.addBreadcrumb({
          category: 'ai.response',
          message: 'Received wine enrichment from Claude',
          level: 'info',
        })

        return result
      } catch (error) {
        span.setStatus({ code: 2, message: 'error' })

        Sentry.captureException(error, {
          tags: {
            errorType: 'claude_api_error',
            component: 'ClaudeAPI',
            operation: 'enrichWineData',
          },
          contexts: {
            request: {
              wine_name: wineName,
              has_vintage: !!existingVintage,
            },
          },
        })

        return {
          enrichmentData: null,
          error:
            error instanceof Error
              ? error.message
              : 'Failed to enrich wine data with AI',
        }
      }
    }
  )
}

export async function enrichWineFromImage(
  file: File
): Promise<WineEnrichmentResponse> {
  return Sentry.startSpan(
    {
      name: 'claude.enrichWineFromImage',
      op: 'ai.request',
      attributes: {
        'ai.model': CLAUDE_MODEL,
        'ai.request.file_size': file.size,
        'ai.request.file_type': file.type,
      },
    },
    async (span) => {
      try {
        Sentry.addBreadcrumb({
          category: 'ai.request',
          message: 'Requesting wine enrichment from image',
          level: 'info',
          data: {
            fileSize: file.size,
            fileType: file.type,
          },
        })

        // Convert file to base64
        const base64Image = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => {
            const result = reader.result as string
            const base64 = result.split(',')[1]
            resolve(base64)
          }
          reader.onerror = reject
          reader.readAsDataURL(file)
        })

        const request: WineEnrichmentFromImageRequest = {
          type: 'wine-enrichment-from-image',
          base64Image,
          imageMediaType: file.type,
        }

        const result = await callClaudeProxy<WineEnrichmentResponse>(request)

        span.setStatus({ code: 1, message: 'ok' })
        return result
      } catch (error) {
        span.setStatus({ code: 2, message: 'error' })
        Sentry.captureException(error)
        return {
          enrichmentData: null,
          error: error instanceof Error ? error.message : 'Failed to identify wine from photo',
        }
      }
    }
  )
}

export async function enrichWineryData(
  wineryName: string
): Promise<WineryEnrichmentResponse> {
  return Sentry.startSpan(
    {
      name: 'claude.enrichWineryData',
      op: 'ai.request',
      attributes: {
        'ai.model': CLAUDE_MODEL,
        'ai.request.winery_name': wineryName,
      },
    },
    async (span) => {
      try {
        Sentry.addBreadcrumb({
          category: 'ai.request',
          message: 'Requesting winery enrichment from Claude',
          level: 'info',
          data: {
            wineryName,
          },
        })

        const request: WineryEnrichmentRequest = {
          type: 'winery-enrichment',
          wineryName,
        }

        const result = await callClaudeProxy<WineryEnrichmentResponse>(request)

        span.setStatus({ code: 1, message: 'ok' })
        return result
      } catch (error) {
        span.setStatus({ code: 2, message: 'error' })
        Sentry.captureException(error, {
          tags: {
            errorType: 'claude_api_error',
            component: 'ClaudeAPI',
            operation: 'enrichWineryData',
          },
          contexts: {
            request: {
              winery_name: wineryName,
            },
          },
        })

        return {
          enrichmentData: null,
          error: error instanceof Error ? error.message : 'Failed to enrich winery data',
        }
      }
    }
  )
}

function isOrderDocumentMediaType(value: string): value is OrderDocumentMediaType {
  return (ORDER_DOCUMENT_MEDIA_TYPES as readonly string[]).includes(value)
}

export async function parseOrderDocument(file: File): Promise<OrderParseResponse> {
  return Sentry.startSpan(
    {
      name: 'claude.parseOrderDocument',
      op: 'ai.request',
      attributes: {
        'ai.model': CLAUDE_MODEL,
        'ai.request.file_size': file.size,
        'ai.request.file_type': file.type,
      },
    },
    async (span) => {
      try {
        if (!isOrderDocumentMediaType(file.type)) {
          throw new Error(`Unsupported file type: ${file.type || 'unknown'}`)
        }

        Sentry.addBreadcrumb({
          category: 'ai.request',
          message: 'Parsing order document',
          level: 'info',
          data: { fileSize: file.size, fileType: file.type },
        })

        const base64File = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => {
            const result = reader.result as string
            resolve(result.split(',')[1])
          }
          reader.onerror = reject
          reader.readAsDataURL(file)
        })

        const request: OrderParseRequest = {
          type: 'parse-order-document',
          base64File,
          mediaType: file.type,
        }

        const result = await callClaudeProxy<OrderParseResponse>(request)

        span.setStatus({ code: 1, message: 'ok' })
        return result
      } catch (error) {
        span.setStatus({ code: 2, message: 'error' })
        Sentry.captureException(error, {
          tags: {
            errorType: 'claude_api_error',
            component: 'ClaudeAPI',
            operation: 'parseOrderDocument',
          },
        })
        throw error
      }
    },
  )
}

export async function findWineOffer(request: Omit<FindOfferRequest, 'type'>): Promise<WineOffer> {
  return Sentry.startSpan(
    { name: 'claude.findWineOffer', op: 'ai.request', attributes: { 'ai.model': CLAUDE_MODEL } },
    () => callClaudeProxy<WineOffer>({ type: 'find-offer', ...request }),
  )
}

/** Returns null if there was nothing to go on. */
export async function generateTasteProfile(
  request: Omit<TasteProfileRequest, 'type'>,
): Promise<string | null> {
  return Sentry.startSpan(
    { name: 'claude.generateTasteProfile', op: 'ai.request', attributes: { 'ai.model': CLAUDE_MODEL } },
    async () => {
      const { profile } = await callClaudeProxy<{ profile: string | null }>({
        type: 'taste-profile',
        ...request,
      })
      return profile
    },
  )
}

/** Null if the answer was unusable, an empty list if there is nothing to suggest. */
export async function getBuyingIdeas(
  request: Omit<BuyingIdeasRequest, 'type'>,
): Promise<{ wine: string; explanation: string; wineIndex: number | null }[] | null> {
  return Sentry.startSpan(
    { name: 'claude.getBuyingIdeas', op: 'ai.request', attributes: { 'ai.model': PAIRING_MODEL } },
    async () => {
      const { ideas } = await callClaudeProxy<{ ideas: Awaited<ReturnType<typeof getBuyingIdeas>> }>({
        type: 'buying-ideas',
        ...request,
      })
      return ideas
    },
  )
}

/** One region (or null) per wine, in the same order. Null if the answer was unusable. */
export async function findRegions(
  request: Omit<FindRegionsRequest, 'type'>,
): Promise<(string | null)[] | null> {
  return Sentry.startSpan(
    { name: 'claude.findRegions', op: 'ai.request', attributes: { 'ai.model': CLAUDE_MODEL } },
    async () => {
      const { regions } = await callClaudeProxy<{ regions: (string | null)[] | null }>({
        type: 'find-regions',
        ...request,
      })
      return regions
    },
  )
}

/** One entry per vintage; without a source there is no rating. Null if the answer was unusable. */
export async function rateVintages(request: Omit<RateVintagesRequest, 'type'>): Promise<
  | {
      vintage: number
      rating: 'excellent' | 'good' | 'average' | 'difficult' | null
      note: string
      source: { url: string; title: string } | null
    }[]
  | null
> {
  return Sentry.startSpan(
    { name: 'claude.rateVintages', op: 'ai.request', attributes: { 'ai.model': CLAUDE_MODEL } },
    async () => {
      const { vintages } = await callClaudeProxy<{ vintages: Awaited<ReturnType<typeof rateVintages>> }>({
        type: 'rate-vintages',
        ...request,
      })
      return vintages
    },
  )
}

export function offerImageToFile({ base64, mediaType }: OfferImage): File {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))
  return new File([bytes], `wine-web.${mediaType.split('/')[1]}`, { type: mediaType })
}
