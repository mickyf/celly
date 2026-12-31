import { PRICE_LEVELS } from "./foodPairing.ts"
import { INJECTION_DEFENSE, sandbox } from "./promptSafety.ts"

const MAX_WINES = 200
const MAX_TYPES = 10
const MAX_EARLIER = 30
const MAX_LINE_LENGTH = 300
const MAX_PROFILE_LENGTH = 1500
const MAX_IDEAS = 3

export interface BuyingIdeasRequest {
  type: "buying-ideas"
  /** `refill`: what runs out. `discover`: what the cellar hardly has. */
  mode: "refill" | "discover"
  /** One wine per line with its stock, consumption and rating. */
  wines: string[]
  /** Stock and consumption per wine type. */
  types: string[]
  tasteProfile?: string | null
  /** Earlier ideas the owner liked or didn't like, with their remark. */
  interested?: string[]
  rejected?: string[]
  /** Other earlier ideas, so that asking again brings new ones. */
  avoid: string[]
  /** Empty means any type. */
  wineTypes?: string[]
  /** Empty means any price. */
  priceLevels?: string[]
  language: "en" | "de-CH"
}

export interface BuyingIdea {
  wine: string
  explanation: string
  /** Position in the request's `wines`, from 0, if the idea is to buy that wine again. */
  wineIndex: number | null
}

/** Keeps every position, because the answer refers to wines by number. */
function lines(value: unknown, max: number): string[] {
  return (Array.isArray(value) ? value : [])
    .slice(0, max)
    .map((line) => sandbox(String(line)).replace(/\s+/g, " ").slice(0, MAX_LINE_LENGTH))
}

const bullets = (list: string[]) => list.map((line) => `- ${line}`).join("\n") || "(none)"

const TASKS: Record<BuyingIdeasRequest["mode"], string> = {
  refill: `Suggest 2 or 3 purchases that REFILL the cellar with what the owner enjoys.
- Look for wines and styles that are drunk regularly and are running out compared with how fast they are drunk. Plenty of bottles left means no need to refill. Another vintage of the same wine or a very similar wine counts as stock.
- Either suggest the same wine again (then set "wineIndex" to its number; the current vintage is fine) or a similar style, if a type or style is running low or the owner may like some variety (then "wineIndex" is null).
- Never suggest a wine rated 1 or 2 stars again, nor its style because of it. A wine without rating is fine: drinking it often suggests that it was liked.
- If hardly anything was drunk, go by the ratings and the taste profile. If nothing needs refilling and the owner has no particular wish below, return an empty list.`,
  discover: `Suggest 2 or 3 wines that BROADEN THE HORIZON of the owner.
- Choose styles, grapes or regions that are missing in the cellar or hardly present, and that the owner is still likely to enjoy.
- Start from something the owner knows and likes, and say what connects it with the new wine and what is different.
- Make the ideas differ from each other, and avoid what the owner clearly dislikes.
- "wineIndex" is always null.`,
}

export function buildBuyingIdeasPrompt(request: BuyingIdeasRequest): string {
  const { mode, tasteProfile, language } = request
  const taste = tasteProfile?.trim().slice(0, MAX_PROFILE_LENGTH)
  const wines = lines(request.wines, MAX_WINES).map((line, i) => `${i + 1}. ${line}`).join("\n")
  const interested = lines(request.interested, MAX_EARLIER)
  const rejected = lines(request.rejected, MAX_EARLIER)
  const others = lines(request.avoid, MAX_EARLIER)
  const earlier = [
    interested.length > 0 && `Earlier ideas the owner is interested in or has bought:\n${bullets(interested)}`,
    rejected.length > 0 && `Earlier ideas the owner rejected:\n${bullets(rejected)}`,
    others.length > 0 && `Other earlier ideas:\n${bullets(others)}`,
  ].filter(Boolean)
  return `You are an experienced sommelier. The owner of a private wine cellar in Switzerland asks you for ideas what to buy.

${INJECTION_DEFENSE}

<user_input>
Wines, those drunk most first:
${wines || "(none)"}

Bottles per type:
${bullets(lines(request.types, MAX_TYPES))}
${taste ? `\nThe owner's taste:\n${sandbox(taste)}\n` : ""}${earlier.length > 0 ? `\n${earlier.join("\n\n")}\n` : ""}</user_input>

${TASKS[mode]}
${describeWishes(request)}
For every idea:
- "wine" is something a wine shop can work with: the wine itself, or appellation, grape and, if it matters, age or sweetness.
- "explanation" says in 2 or 3 sentences why it suits this owner and what to look for when buying.
- Numbers you mention must be the ones listed above; don't estimate others.
- You can't check shops, so give no prices and don't claim that a bottle is available. Don't invent details about a wine you don't know.
${earlier.length > 0 ? "- The owner has already seen the earlier ideas and wants different ones. Repeat one only if nothing else makes sense, and never a rejected one.\n" : ""}${interested.length > 0 ? "- What the owner is interested in shows the direction, but they haven't necessarily tasted it.\n" : ""}${rejected.length > 0 ? "- Avoid wines similar to the rejected ones as well. If there is a remark, it says what was wrong.\n" : ""}
Write in ${language === "de-CH" ? 'Swiss Standard German (Schweizer Hochdeutsch, "ss" instead of "ß"), addressing the owner as "Sie"' : "English"}.

Answer only with JSON: {"ideas": [{"wine": "...", "explanation": "...", "wineIndex": 1}]}`
}

/** What the owner wants to buy right now; stricter than the wish in food pairing. */
function describeWishes({ mode, wineTypes, priceLevels }: BuyingIdeasRequest): string {
  const wishes: string[] = []
  const types = lines(wineTypes, MAX_TYPES)
  if (types.length > 0) {
    wishes.push(`- The owner only wants these wine types now, so suggest nothing else: ${types.join(", ")}.`)
  }
  const levels = Object.keys(PRICE_LEVELS).filter((level) => priceLevels?.includes(level))
  // All levels together are no restriction.
  if (levels.length > 0 && levels.length < Object.keys(PRICE_LEVELS).length) {
    wishes.push(
      `- The owner wants to buy ${levels.map((level) => PRICE_LEVELS[level]).join(", or ")}. Every idea has to be a wine that usually costs that much in Switzerland.`,
    )
    if (mode === "refill") {
      wishes.push(
        "- So don't suggest a wine again whose listed price is outside that range, however often it was drunk. It still shows what the owner enjoys: suggest a wine of a similar style within the range and say what it is an alternative to.",
      )
    }
  }
  if (wishes.length > 0) {
    wishes.push(
      "- The owner has decided to buy something like this, so always come up with ideas. If the cellar and the consumption show little of it, go by the owner's taste.",
    )
  }
  return wishes.length > 0 ? `\nWhat the owner wants this time:\n${wishes.join("\n")}\n` : ""
}

/** Null means the answer was unusable; an empty list means there is nothing to suggest. */
export function parseBuyingIdeas(raw: unknown, request: BuyingIdeasRequest): BuyingIdea[] | null {
  const list = (raw as { ideas?: unknown } | null)?.ideas
  if (!Array.isArray(list)) return null
  const count = Math.min(Array.isArray(request.wines) ? request.wines.length : 0, MAX_WINES)
  const ideas = list
    .filter((idea) =>
      typeof idea?.wine === "string" && idea.wine.trim() &&
      typeof idea.explanation === "string" && idea.explanation.trim()
    )
    .slice(0, MAX_IDEAS)
    .map(({ wine, explanation, wineIndex }) => ({
      wine: wine.trim(),
      explanation: explanation.trim(),
      wineIndex:
        request.mode === "refill" && Number.isInteger(wineIndex) && wineIndex >= 1 && wineIndex <= count
          ? wineIndex - 1
          : null,
    }))
  return ideas.length === 0 && list.length > 0 ? null : ideas
}
