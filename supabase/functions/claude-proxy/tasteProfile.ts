import { INJECTION_DEFENSE, sandbox } from "./promptSafety.ts"

const MAX_LINES = 100
const MAX_LINE_LENGTH = 300
export const MAX_PROFILE_LENGTH = 1500

export interface TasteProfileRequest {
  type: "taste-profile"
  /** The saved profile, possibly edited by the user. */
  currentProfile?: string | null
  /** One wine, tasting or rating per line. */
  drunk: string[]
  cellar: string[]
  tastings: string[]
  pairingRatings: string[]
  language: "en" | "de-CH"
}

function section(title: string, lines: unknown): string {
  const list = (Array.isArray(lines) ? lines : [])
    .filter((line): line is string => typeof line === "string")
    .slice(0, MAX_LINES)
    .map((line) => `- ${sandbox(line).replace(/\s+/g, " ").slice(0, MAX_LINE_LENGTH)}`)
  return `${title}:\n${list.join("\n") || "(none)"}`
}

export function buildTasteProfilePrompt(request: TasteProfileRequest): string {
  const { currentProfile, drunk, cellar, tastings, pairingRatings, language } = request
  const current = currentProfile?.trim().slice(0, MAX_PROFILE_LENGTH)
  return `Write a taste profile of the owner of this wine cellar. A sommelier will use it to choose between wines that suit a dish equally well, and to suggest what to buy.

${INJECTION_DEFENSE}

<user_input>
${current ? `Current profile:\n${sandbox(current)}\n\n` : ""}${section("Tastings, 1 to 5 stars", tastings)}

${section("Rated food pairings", pairingRatings)}

${section("Wines drunk", drunk)}

${section("Wines in the cellar", cellar)}
</user_input>

How to weigh the sources:
- Tastings and rated pairings say what the owner likes. A pairing that didn't fit says something about the combination, not necessarily about the wine.
- Wines drunk and wines in the cellar only show habits. Bottles can be gifts, so describe them as tendencies and never as likes or dislikes.
${current ? "- The owner may have edited the current profile by hand. Keep what it says unless several newer ratings clearly contradict it, and add what is new.\n" : ""}- Say only what the sources support. If there are few or no ratings, keep it short and tentative instead of filling gaps.

The profile:
- at most 150 words, as short plain sentences without headings or lists
- concrete and useful for choosing a wine: styles, grapes, regions, body, acidity, tannin, sweetness, and what to avoid
- no single bottles except as an example, no numbers of bottles, no prices
- written in ${language === "de-CH" ? "Swiss Standard German (Schweizer Hochdeutsch, \"ss\" instead of \"ß\"), in the first person (\"Ich mag ...\")" : "English, in the first person (\"I like ...\")"}

Answer only with JSON: {"profile": "..."}`
}

export function parseTasteProfile(raw: unknown): string | null {
  const profile = (raw as { profile?: unknown } | null)?.profile
  if (typeof profile !== "string" || !profile.trim()) return null
  return profile.trim().slice(0, MAX_PROFILE_LENGTH)
}
