import type Anthropic from "npm:@anthropic-ai/sdk@1.25.0"

export const CLAUDE_MODEL = "claude-sonnet-5-6"
/** Pairing is the feature that has to be good, so it gets the stronger model. */
export const PAIRING_MODEL = "claude-opus-5-6"

// Edge Functions are cut off after 150 seconds without a response, and reading the
// pages and checking the pictures afterwards can take another 36.
const WEB_TIMEOUT_MS = 105_000
const MAX_CONTINUATIONS = 2

interface AskClaudeOptions {
  /** Request type, for the logs. */
  label: string
  model?: string
  content: Anthropic.MessageParam["content"]
  /**
   * How much the model thinks. Both models always think, so `low` is the
   * setting for plain lookups and extraction.
   */
  effort: "low" | "medium" | "high"
  /** Thinking counts towards this limit, so leave room beyond the answer. */
  maxTokens: number
  /** Fail after this time instead of retrying. */
  timeoutMs?: number
}

type Client = Pick<Anthropic, "messages">

/**
 * Sends one user message and returns the text of the answer. A refusal or a cut-off
 * answer is logged and yields whatever text there is; callers already treat text
 * without usable JSON as "no result".
 */
export async function askClaude(anthropic: Client, options: AskClaudeOptions): Promise<string> {
  const message = await anthropic.messages.create(
    buildRequest(options),
    options.timeoutMs ? { timeout: options.timeoutMs, maxRetries: 0 } : undefined,
  )
  logUsage(options.label, message)
  warnUnlessFinished(options.label, message)
  return textOf(message.content)
}

export interface WebAnswer {
  text: string
  /** Every page the search returned, URL to title. Anything else the model cites is made up. */
  pages: Map<string, string>
}

/**
 * The search result behind an address the model cites, or null if there is none.
 * The model sometimes adds or drops a trailing slash or fragment.
 */
export function findPage(url: unknown, pages: WebAnswer["pages"]): { url: string; title: string } | null {
  if (typeof url !== "string") return null
  const normalize = (u: string) => u.trim().replace(/#.*$/, "").replace(/\/$/, "")
  for (const [known, title] of pages) {
    if (normalize(known) === normalize(url)) return { url: known, title }
  }
  return null
}

/** Like `askClaude`, but the model can search the web first. */
export async function askClaudeWithWeb(
  anthropic: Client,
  { maxSearches, ...options }: AskClaudeOptions & { maxSearches: number },
): Promise<WebAnswer> {
  const request = {
    ...buildRequest(options),
    tools: [{
      type: "web_search_20260318" as const,
      name: "web_search" as const,
      max_uses: maxSearches,
      // Plain searches only; filtering results with code would cost time we don't have.
      allowed_callers: ["direct" as const],
      user_location: { type: "approximate" as const, country: "CH" },
    }],
  }
  const deadline = Date.now() + WEB_TIMEOUT_MS
  const pages = new Map<string, string>()

  for (let turn = 0; ; turn++) {
    const message = await anthropic.messages.create(request, {
      timeout: Math.max(deadline - Date.now(), 1000),
      maxRetries: 0,
    })
    logUsage(options.label, message)
    for (const block of message.content) {
      if (block.type !== "web_search_tool_result") continue
      if (Array.isArray(block.content)) {
        for (const page of block.content) pages.set(page.url, page.title)
      } else {
        console.warn(`claude-proxy: ${options.label} search failed: ${block.content.error_code}`)
      }
    }
    if (message.stop_reason === "pause_turn" && turn < MAX_CONTINUATIONS) {
      request.messages = [...request.messages, { role: "assistant", content: message.content }]
      continue
    }
    warnUnlessFinished(options.label, message)
    // Remarks between searches are not part of the answer.
    const lastSearch = message.content.findLastIndex((b) => b.type === "web_search_tool_result")
    return { text: textOf(message.content.slice(lastSearch + 1)), pages }
  }
}

function buildRequest({ model = CLAUDE_MODEL, content, effort, maxTokens }: AskClaudeOptions) {
  return {
    model,
    max_tokens: maxTokens,
    thinking: { type: "adaptive" as const },
    output_config: { effort },
    messages: [{ role: "user", content }] as Anthropic.MessageParam[],
  }
}

/** One line per answer in the function logs, to see where the money goes. */
function logUsage(label: string, { model, usage }: Anthropic.Message) {
  console.log(JSON.stringify({
    event: "claude-usage",
    label,
    model,
    inputTokens: usage?.input_tokens ?? 0,
    // Includes thinking.
    outputTokens: usage?.output_tokens ?? 0,
    webSearches: usage?.server_tool_use?.web_search_requests ?? 0,
  }))
}

function warnUnlessFinished(label: string, message: Anthropic.Message) {
  if (message.stop_reason !== "end_turn") {
    console.warn(`claude-proxy: ${label} stopped with ${message.stop_reason}`)
  }
}

function textOf(content: Anthropic.ContentBlock[]): string {
  return content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("")
}
