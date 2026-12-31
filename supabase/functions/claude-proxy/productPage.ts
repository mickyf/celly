// Reads the picture and the price from a shop or winery page.

export interface ProductPage {
  /** Possible pictures of the bottle, most likely first. */
  imageUrls: string[]
  offers: Array<{ price: number; currency: string | null }>
}

const NOT_A_BOTTLE = /logo|placeholder|banner|favicon|no[-_]?image|\.svg(?:$|\?)/i
const MAX_IMAGES_PER_PAGE = 4
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"]
const MAX_HTML_BYTES = 2 * 1024 * 1024
const MAX_IMAGE_BYTES = 3 * 1024 * 1024
const MIN_IMAGE_BYTES = 4 * 1024
const MAX_REDIRECTS = 3
const TIMEOUT_MS = 8000

/** Only public https hosts: the URLs come from pages we don't control. */
export function isPublicHttpsUrl(url: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }
  const host = parsed.hostname
  return (
    parsed.protocol === "https:" &&
    parsed.port === "" &&
    !parsed.username &&
    !parsed.password &&
    !host.startsWith("[") &&
    !/^[\d.]+$/.test(host) &&
    /\.[a-z][a-z0-9-]*$/i.test(host) &&
    !/\.(local|localhost|internal|lan|home|arpa)$/i.test(host)
  )
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#x2f;|&#47;/gi, "/")
    .replace(/&quot;|&#34;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;|&#38;/gi, "&")
}

function attribute(tag: string, name: string): string | null {
  const match = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"))
  const value = match?.[1] ?? match?.[2]
  return value ? decodeEntities(value.trim()) : null
}

function metaContent(html: string, names: string[]): string | null {
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const key = (attribute(tag, "property") ?? attribute(tag, "name") ?? attribute(tag, "itemprop"))?.toLowerCase()
    const content = attribute(tag, "content")
    if (key && names.includes(key) && content) return content
  }
  return null
}

/** Lower-case words without accents, so "Più" matches "piu". */
export function words(text: string): string[] {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().match(/[a-z0-9]{3,}/g) ?? []
}

/**
 * The words that tell this wine apart. Shops spell the winery differently or leave
 * it out, so it only counts when the wine has no name of its own.
 */
export function distinctiveWords(wineName: string, wineryName?: string | null): string[] {
  const all = [...new Set(words(wineName))].filter((word) => !/^(19|20)\d\d$/.test(word))
  const winery = words(wineryName ?? "")
  const own = all.filter((word) => !winery.includes(word))
  return own.length > 0 ? own : all
}

/** Pictures in the page whose description or file name mentions the wine. */
function picturesOf(html: string, wanted: string[]): string[] {
  if (wanted.length === 0) return []
  return [...html.matchAll(/<img\b[^>]*>/gi)]
    .flatMap(([tag]) => {
      // Lazy loading puts the real address into a data attribute.
      const src = attribute(tag, "data-src") ?? attribute(tag, "src")
      if (!src || src.startsWith("data:")) return []
      const text = words(`${attribute(tag, "alt") ?? ""} ${src}`)
      const score = wanted.filter((word) => text.includes(word)).length
      return score * 2 >= wanted.length ? [{ src, score }] : []
    })
    .sort((a, b) => b.score - a.score)
    .map(({ src }) => src)
}

type Json = Record<string, unknown>

function* walk(node: unknown, depth = 0): Generator<Json> {
  if (depth > 12 || !node || typeof node !== "object") return
  if (!Array.isArray(node)) yield node as Json
  for (const child of Object.values(node)) yield* walk(child, depth + 1)
}

const isType = (node: Json, type: string) => [node["@type"]].flat().includes(type)

function firstImage(value: unknown): string | null {
  const first = Array.isArray(value) ? value[0] : value
  if (typeof first === "string") return first
  const url = (first as Json | null | undefined)?.url
  return typeof url === "string" ? url : null
}

export function parseProductPage(html: string, pageUrl: string, wanted: string[] = []): ProductPage {
  const offers: ProductPage["offers"] = []
  const images: Array<string | null> = []

  for (const [, body] of html.matchAll(
    /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    let data: unknown
    try {
      data = JSON.parse(body)
    } catch {
      continue
    }
    for (const node of walk(data)) {
      if (isType(node, "Product")) images.push(firstImage(node.image))
      if (isType(node, "Offer") || isType(node, "AggregateOffer")) {
        const price = Number(node.price ?? node.lowPrice)
        if (price > 0) {
          offers.push({
            price,
            currency: typeof node.priceCurrency === "string" ? node.priceCurrency.toUpperCase() : null,
          })
        }
      }
    }
  }
  const metaPrice = Number(metaContent(html, ["product:price:amount", "og:price:amount", "price"]))
  if (metaPrice > 0) {
    offers.push({
      price: metaPrice,
      currency:
        metaContent(html, ["product:price:currency", "og:price:currency", "pricecurrency"])?.toUpperCase() ?? null,
    })
  }

  images.push(metaContent(html, ["og:image", "og:image:secure_url", "og:image:url", "twitter:image"]))
  images.push(...picturesOf(html, wanted))

  const imageUrls = new Set<string>()
  for (const image of images) {
    if (!image || NOT_A_BOTTLE.test(image)) continue
    try {
      const url = new URL(image, pageUrl)
      if (url.protocol === "http:") url.protocol = "https:"
      if (isPublicHttpsUrl(url.href)) imageUrls.add(url.href)
    } catch {
      // Not a usable address; try the next one.
    }
  }
  return { imageUrls: [...imageUrls].slice(0, MAX_IMAGES_PER_PAGE), offers }
}

/** Checks every redirect target, not just the first address. */
async function fetchPublic(url: string, accept: string, fetchFn: typeof fetch): Promise<Response | null> {
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!isPublicHttpsUrl(url)) return null
    const response = await fetchFn(url, {
      redirect: "manual",
      signal,
      headers: { Accept: accept, "Accept-Language": "de-CH,de;q=0.9,en;q=0.7", "User-Agent": "Mozilla/5.0 (compatible)" },
    })
    const location = response.headers.get("location")
    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel()
      url = new URL(location, url).href
      continue
    }
    if (response.ok) return response
    await response.body?.cancel()
    return null
  }
  return null
}

/** Stops at the limit instead of trusting Content-Length. */
async function readUpTo(response: Response, limit: number): Promise<{ bytes: Uint8Array; complete: boolean }> {
  const chunks: Uint8Array[] = []
  let size = 0
  let complete = true
  const reader = response.body?.getReader()
  while (reader) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    size += value.length
    if (size > limit) {
      complete = false
      await reader.cancel()
      break
    }
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return { bytes, complete }
}

export async function loadProductPage(
  url: string,
  fetchFn: typeof fetch = fetch,
  wanted: string[] = [],
): Promise<ProductPage | null> {
  try {
    const response = await fetchPublic(url, "text/html", fetchFn)
    if (!response) return null
    if (!response.headers.get("content-type")?.includes("html")) {
      await response.body?.cancel()
      return null
    }
    const { bytes } = await readUpTo(response, MAX_HTML_BYTES)
    return parseProductPage(new TextDecoder().decode(bytes), url, wanted)
  } catch (error) {
    console.warn("find-offer: page not readable", new URL(url).hostname, String(error))
    return null
  }
}

export interface LoadedImage {
  base64: string
  mediaType: string
}

export async function loadImage(url: string, fetchFn: typeof fetch = fetch): Promise<LoadedImage | null> {
  try {
    const response = await fetchPublic(url, IMAGE_TYPES.join(","), fetchFn)
    if (!response) return null
    const mediaType = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? ""
    if (!IMAGE_TYPES.includes(mediaType)) {
      await response.body?.cancel()
      return null
    }
    const { bytes, complete } = await readUpTo(response, MAX_IMAGE_BYTES)
    if (!complete || bytes.length < MIN_IMAGE_BYTES) return null
    let binary = ""
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    }
    return { base64: btoa(binary), mediaType }
  } catch (error) {
    console.warn("find-offer: image not readable", new URL(url).hostname, String(error))
    return null
  }
}
