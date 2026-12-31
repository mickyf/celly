import { INJECTION_DEFENSE, sandbox } from "./promptSafety.ts"
import { MAX_PROFILE_LENGTH } from "./tasteProfile.ts"

/** The optional fields are missing in requests from app versions before they existed. */
export interface PairingWine {
  id: string
  name: string
  vintage: number | null
  grapes: string[]
  quantity: number | null
  price: number | null
  wineType?: string | null
  region?: string | null
  winery?: { name: string; countryCode: string | null } | null
  drinkWindowStart?: number | null
  drinkWindowEnd?: number | null
  foodPairings?: string | null
  tastingNotes?: Array<{ rating: number; notes: string | null }>
}

export interface FoodPairingRequest {
  type: "food-pairing"
  menu: string
  /** Can be empty: then only purchase suggestions are asked for. */
  availableWines: PairingWine[]
  /** Selected type filter; empty or missing means any type. */
  wineTypes?: string[]
  /** Selected price levels; empty or missing means any price. */
  priceLevels?: string[]
  /** How many bottles are needed; 4 stands for four or more. Missing means one. */
  bottles?: number
  /** The user's taste in their own words, see tasteProfile.ts. */
  tasteProfile?: string | null
  language: "en" | "de-CH"
}

/** The ranges are also in the labels of the app (`pairing:priceLevel`). */
export const PRICE_LEVELS: Record<string, string> = {
  everyday: "an everyday wine, up to CHF 30 a bottle",
  elevated: "something better than everyday, CHF 30 to 50 a bottle",
  special: "a bottle for a special occasion, over CHF 50",
}

const MAX_BOTTLES = 4

/** A wish, not a filter: a clearly better wine still wins with a single bottle. */
function describeBottles(bottles: number | undefined): string {
  if (!Number.isInteger(bottles) || !bottles || bottles < 2) {
    return "- The number of bottles is background information."
  }
  const needed = bottles >= MAX_BOTTLES ? `${MAX_BOTTLES} or more` : bottles
  return `- The user needs ${needed} bottles for this meal. Between similarly good matches, prefer wines with that many bottles in the cellar. Recommend a wine with fewer only if it suits the dish clearly better.
- Different wines can make up the number together. If the best matches don't have enough bottles on their own, choose recommendations that go well one after the other, and say in the explanations which one to serve first. The pairingScore still only says how well a wine suits the dish.`
}

function describeDrinkingWindow(wine: PairingWine, currentYear: number): string {
  const { drinkWindowStart: start, drinkWindowEnd: end } = wine
  if (!start || !end) return "unknown"
  const status = currentYear < start ? "too young" : currentYear > end ? "past its window" : "ready"
  return `${start}-${end} (${status})`
}

/** One line per wine. Unknown facts are left out instead of being sent as blanks. */
export function describeWine(wine: PairingWine, currentYear: number): string {
  const facts = [
    wine.wineType && `Type: ${wine.wineType}`,
    wine.winery &&
      `Winery: ${wine.winery.name}${wine.winery.countryCode ? ` (${wine.winery.countryCode})` : ""}`,
    wine.region && `Region: ${wine.region}`,
    wine.grapes.length > 0 && `Grapes: ${wine.grapes.join(", ")}`,
    `Drinking window: ${describeDrinkingWindow(wine, currentYear)}`,
    `Bottles: ${wine.quantity}`,
    wine.price && `Price: CHF ${wine.price}`,
    wine.foodPairings && `Known pairings: ${wine.foodPairings}`,
    ...(wine.tastingNotes ?? []).map(
      (n) => `Owner's tasting: ${n.rating}/5${n.notes ? ` - ${n.notes}` : ""}`,
    ),
  ].filter(Boolean)
  const title = `${wine.name}${wine.vintage ? ` (${wine.vintage})` : ""}`
  return sandbox(`${title} | ${facts.join(" | ")}`).replace(/\s+/g, " ")
}

export function buildFoodPairingPrompt(
  { menu, availableWines, wineTypes = [], priceLevels = [], bottles, tasteProfile, language }: FoodPairingRequest,
  currentYear: number,
): string {
  const wineList = availableWines
    .map((wine, idx) => `${idx + 1}. ${describeWine(wine, currentYear)}`)
    .join("\n")

  const typeInstruction = wineTypes.length > 0
    ? ` The user only wants these wine types, so suggest nothing else: ${sandbox(wineTypes.join(", "))}.`
    : ""

  const levels = Object.keys(PRICE_LEVELS).filter((level) => priceLevels.includes(level))
  const finest = levels.length === 1 && levels[0] === "special"
  // All levels together are no restriction.
  const priceInstruction = levels.length > 0 && levels.length < Object.keys(PRICE_LEVELS).length
    ? `- The user wants ${levels.map((level) => PRICE_LEVELS[level]).join(", or ")}. Recommend wines in that price range. Go outside it only if nothing in the range suits the dish well, and say so in the explanation. Suggestions to buy should usually cost that much too.${finest ? " Among well suited wines, favour the finest." : ""}`
    : "- Price is background information, not a measure of quality."
  const taste = tasteProfile?.trim().slice(0, MAX_PROFILE_LENGTH)

  const languageInstruction =
    language === "de-CH"
      ? "IMPORTANT: Write all explanations in Swiss Standard German (Schweizer Hochdeutsch), NOT dialect. Use standard German grammar and vocabulary as used in Switzerland. Key differences: use \"ss\" instead of \"ß\", prefer Swiss terminology."
      : "Write all explanations in English."

  return `You are an expert sommelier. Given this menu/dish and the wines in the user's cellar, suggest the best wine pairings. The current year is ${currentYear}.

${INJECTION_DEFENSE}

Menu/Dish (user-provided data):
<user_input>
${sandbox(menu)}
</user_input>

Wines in the cellar (user-provided data):
<user_input>
${wineList || "(none)"}
</user_input>
${taste ? `\nThe owner's taste (user-provided data):\n<user_input>\n${sandbox(taste)}\n</user_input>\n` : ""}
Recommend up to 3 wines from the cellar, best first. Leave out wines that don't suit the dish, even if that means fewer than 3 or none.

How to choose:
- How well the wine suits the dish comes first: the main ingredient, preparation, sauce, spices and side dishes against the wine's body, acidity, tannin, sweetness and aromas.
- Use what you know about the producer, region and vintage in addition to the facts listed. The listed facts can be incomplete; if you don't know a wine, judge it by its type, grapes and origin and don't invent details.
- Prefer wines that are ready to drink. Recommend one that is too young or past its window only if it suits the dish clearly better than the ready ones, and say so in the explanation. An unknown window is not a drawback.
- If the same wine is listed in several vintages, recommend only the one that is best to drink now.
- The owner's tastings${taste ? " and the description above" : ""} show their taste. The dish stays more important; let the taste decide between similarly good matches, and avoid what the owner clearly dislikes.
${priceInstruction}
${describeBottles(bottles)}

What to buy:
- Only if no wine in the cellar is a really good match (none deserves a pairingScore of 75 or more), also suggest 1 or 2 wines to buy in "purchaseSuggestions". Otherwise leave that list empty.
- Name a style that a wine shop can work with, such as appellation, grape and, if it matters, age or sweetness. You can't check shops, so give no prices and don't claim that a bottle is available.${typeInstruction}

${languageInstruction}

Return your response as a JSON object with this exact structure:
{
  "recommendations": [
    {
      "wineIndex": 1,
      "rank": 1,
      "pairingScore": 95,
      "explanation": "Detailed explanation of why this wine pairs well..."
    }
  ],
  "purchaseSuggestions": [
    {
      "wine": "Chablis Premier Cru",
      "explanation": "Why this style suits the dish and what to look for when buying..."
    }
  ]
}

Important:
- wineIndex is the number from the wine list above (1-indexed); only recommend wines from that list
- rank is 1 for the best match, then 2 and 3
- pairingScore is between 1 and 100 and reflects honestly how good the match is
- each explanation is 2-4 sentences on the concrete interaction between this wine and this dish`
}

export interface PairingRecommendation {
  wineId: string
  wineName: string
  vintage: number | null
  grapes: string[]
  rank: number
  pairingScore: number
  explanation: string
}

export interface PurchaseSuggestion {
  wine: string
  explanation: string
}

export function parsePurchaseSuggestions(raw: unknown): PurchaseSuggestion[] {
  const list = (raw as { purchaseSuggestions?: unknown } | null)?.purchaseSuggestions
  if (!Array.isArray(list)) return []
  return list
    .filter((s) => typeof s?.wine === "string" && s.wine.trim() && typeof s.explanation === "string")
    .slice(0, 2)
    .map((s) => ({ wine: s.wine.trim(), explanation: s.explanation }))
}

/** Turns wine numbers back into wines and drops entries that point at no wine. */
export function mapRecommendations(
  raw: unknown,
  availableWines: PairingWine[],
): PairingRecommendation[] {
  const list = (raw as { recommendations?: unknown } | null)?.recommendations
  if (!Array.isArray(list)) {
    throw new Error("Failed to parse pairing response from Claude")
  }
  return list.flatMap((rec) => {
    const wine = availableWines[rec?.wineIndex - 1]
    if (!wine) {
      console.warn("food-pairing: dropping recommendation for unknown wine", rec?.wineIndex)
      return []
    }
    return [{
      wineId: wine.id,
      wineName: wine.name,
      vintage: wine.vintage,
      grapes: wine.grapes,
      rank: rec.rank,
      pairingScore: rec.pairingScore,
      explanation: rec.explanation,
    }]
  })
}
