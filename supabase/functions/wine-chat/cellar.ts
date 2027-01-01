const MAX_NOTE_LENGTH = 200
const MAX_DRUNK = 60
const MAX_MENU_LENGTH = 120

interface Wine {
  id: string
  name: string
  vintage: number | null
  wine_type: string | null
  grapes: string[] | null
  region: string | null
  winery_id: string | null
  quantity: number | null
  price: number | null
  bottle_size: string | null
  drink_window_start: number | null
  drink_window_end: number | null
}

export interface CellarSources {
  wines: Wine[]
  wineries: { id: string; name: string; country_code: string | null }[]
  /** Newest first. */
  tastingNotes: { wine_id: string; rating: number | null; notes: string | null }[]
  /** Withdrawals of the last 12 months. */
  withdrawals: { wine_id: string; quantity: number }[]
  /** Newest first. */
  ideas: { wine: string; note: string; verdict: string | null }[]
  /** Newest first, only rated ones. */
  pairings: {
    menu: string
    recommendations: { wineId: string; wineName: string }[]
    /** By wine id. */
    ratings: Record<string, { fits: boolean; note: string }>
  }[]
  tasteProfile: string | null
}

/** What the model puts into a link to a wine; the app finds the wine by it again. */
export const wineRef = (id: string) => id.slice(0, 8)

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim()

const list = (title: string, lines: string[]) =>
  `## ${title}\n${lines.map((line) => `- ${line}`).join("\n") || "(none)"}`

/**
 * Everything the chat knows about the user, one line per wine. The same data must give
 * the same text, so that follow-up questions can read it from the prompt cache.
 */
export function describeCellar(sources: CellarSources): string {
  const { wines, wineries, tastingNotes, withdrawals, ideas, pairings, tasteProfile } = sources
  const wineryById = new Map(wineries.map((winery) => [winery.id, winery]))
  const drunk = new Map<string, number>()
  for (const { wine_id, quantity } of withdrawals) drunk.set(wine_id, (drunk.get(wine_id) ?? 0) + quantity)
  const latestNote = new Map<string, CellarSources["tastingNotes"][number]>()
  for (const note of tastingNotes) if (!latestNote.has(note.wine_id)) latestNote.set(note.wine_id, note)

  const describe = (wine: Wine) => {
    const winery = wine.winery_id ? wineryById.get(wine.winery_id) : undefined
    const note = latestNote.get(wine.id)
    const count = drunk.get(wine.id)
    return [
      `[${wineRef(wine.id)}] ${oneLine(wine.name)}${wine.vintage ? ` ${wine.vintage}` : ""}`,
      wine.wine_type,
      wine.grapes?.join("/"),
      wine.region,
      winery && [oneLine(winery.name), winery.country_code].filter(Boolean).join(" "),
      (wine.quantity ?? 0) > 0 && `${wine.quantity} in stock`,
      wine.bottle_size && wine.bottle_size !== "75cl" && wine.bottle_size,
      wine.price && `CHF ${wine.price}`,
      wine.drink_window_start && wine.drink_window_end &&
        `drink ${wine.drink_window_start}-${wine.drink_window_end}`,
      count && `${count} drunk in the last 12 months`,
      note?.rating && `rated ${note.rating}/5`,
      note?.notes?.trim() && `note: ${oneLine(note.notes).slice(0, MAX_NOTE_LENGTH)}`,
    ].filter(Boolean).join("; ")
  }

  const byName = [...wines].sort((a, b) => (a.name + a.id < b.name + b.id ? -1 : 1))
  const inStock = byName.filter((wine) => (wine.quantity ?? 0) > 0)
  const finished = byName
    .filter((wine) => !(wine.quantity ?? 0) && (drunk.has(wine.id) || latestNote.has(wine.id)))
    .slice(0, MAX_DRUNK)
  const judged = (...verdicts: string[]) =>
    ideas
      .filter((idea) => idea.verdict && verdicts.includes(idea.verdict))
      .map((idea) => oneLine(idea.note ? `${idea.wine}: ${idea.note}` : idea.wine))

  const ratedPairings = pairings.flatMap(({ menu, recommendations, ratings }) =>
    recommendations.flatMap(({ wineId, wineName }) => {
      const rating = ratings[wineId]
      if (!rating) return []
      const verdict = rating.fits ? "fits" : "doesn't fit"
      const note = rating.note ? `: ${oneLine(rating.note)}` : ""
      return [`${verdict}: [${wineRef(wineId)}] ${oneLine(wineName)} with ${oneLine(menu).slice(0, MAX_MENU_LENGTH)}${note}`]
    })
  )

  return [
    `## Taste profile\n${tasteProfile?.trim() || "(none)"}`,
    list("Wines in the cellar", inStock.map(describe)),
    list("Finished wines", finished.map(describe)),
    list("Food pairings the owners rated", ratedPairings),
    list("Wish list", judged("interested")),
    list("Buying ideas the user turned down", judged("rejected")),
  ].join("\n\n")
}
