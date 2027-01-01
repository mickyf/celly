import type Anthropic from "npm:@anthropic-ai/sdk@1.25.0"

/** For everything else, including the chat: about half the price. */
export const CLAUDE_MODEL = "claude-sonnet-5-6"
/** For what has to be good: pairing and buying ideas. */
export const PAIRING_MODEL = "claude-opus-5-6"

/** One line per answer in the function logs, to see where the money goes. */
export function logUsage(label: string, { model, usage }: Pick<Anthropic.Message, "model" | "usage">) {
  console.log(JSON.stringify({
    event: "claude-usage",
    label,
    model,
    inputTokens: usage?.input_tokens ?? 0,
    cacheWriteTokens: usage?.cache_creation_input_tokens ?? 0,
    cacheReadTokens: usage?.cache_read_input_tokens ?? 0,
    // Includes thinking.
    outputTokens: usage?.output_tokens ?? 0,
    webSearches: usage?.server_tool_use?.web_search_requests ?? 0,
  }))
}
