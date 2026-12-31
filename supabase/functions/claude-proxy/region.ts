import { INJECTION_DEFENSE, sandbox } from "./promptSafety.ts"

const MAX_REGION_LENGTH = 60
const MAX_WINES = 300
const MAX_KNOWN = 100
const MAX_LINE_LENGTH = 200

/** Broad on purpose: the region is used to filter and to look up vintages. */
export const REGION_RULES = `the broad wine region the grapes come from, not the appellation, village or vineyard (Barolo is "Piemont", Pauillac is "Bordeaux"), and not just the country, except for Chile. Use the name common in Switzerland in German:
  - Switzerland: the canton, such as Wallis, Waadt, Tessin, Graubünden, Zürich
  - Italy: the administrative region, such as Piemont, Toskana, Venetien, Sizilien, Apulien, Südtirol
  - France: Bordeaux, Burgund, Champagne, Rhône, Loire, Elsass, Languedoc, Provence, Beaujolais
  - Spain and Portugal: the well-known region, such as Rioja, Ribera del Duero, Priorat, Douro, Alentejo
  - USA and Australia: the state, such as Kalifornien, Oregon, Südaustralien
  - Chile: always "Chile", because vintages are hardly ever judged by valley
  - elsewhere: the best-known region of that size, such as Burgenland, Mosel, Mendoza, Stellenbosch`

export interface FindRegionsRequest {
  type: "find-regions"
  /** One wine per line. */
  wines: string[]
  /** Regions already in use, for the same spelling. */
  known: string[]
}

export function parseRegion(value: unknown): string | null {
  if (typeof value !== "string") return null
  const region = value.replace(/\s+/g, " ").trim()
  return region && region.length <= MAX_REGION_LENGTH ? region : null
}

/** Keeps every position, because the answer refers to wines by number. */
const lines = (value: unknown, max: number) =>
  (Array.isArray(value) ? value : [])
    .slice(0, max)
    .map((line) => sandbox(String(line)).replace(/\s+/g, " ").slice(0, MAX_LINE_LENGTH))

export function buildRegionsPrompt(request: FindRegionsRequest): string {
  const known = lines(request.known, MAX_KNOWN)
  return `You are a wine expert. Name the region of every wine in this list.

${INJECTION_DEFENSE}

<user_input>
${lines(request.wines, MAX_WINES).map((line, i) => `${i + 1}. ${line}`).join("\n")}
${known.length > 0 ? `\nRegions already in use: ${known.join(", ")}\n` : ""}</user_input>

The region is ${REGION_RULES}

- Go by the wine itself. A winery can make wines from several regions, so its home is only a hint.
- If a region already in use fits, write it exactly like that.
- If you don't know the wine and neither its name nor its winery tells the region, use null. The owner checks the list, and a gap is better than a guess.

Answer only with JSON that has every number once: {"regions": {"1": "Piemont", "2": null}}`
}

/** One entry per wine of the request, or null if the answer was unusable. */
export function parseRegions(raw: unknown, request: FindRegionsRequest): (string | null)[] | null {
  const regions = (raw as { regions?: unknown } | null)?.regions
  if (!regions || typeof regions !== "object" || Array.isArray(regions)) return null
  const count = Array.isArray(request.wines) ? request.wines.length : 0
  return Array.from({ length: count }, (_, i) =>
    parseRegion((regions as Record<string, unknown>)[String(i + 1)]))
}
