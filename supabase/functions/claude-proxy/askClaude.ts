import type Anthropic from "npm:@anthropic-ai/sdk@1.25.0"

export const CLAUDE_MODEL = "claude-sonnet-5-6"
/** Pairing is the feature that has to be good, so it gets the stronger model. */
export const PAIRING_MODEL = "claude-opus-5-6"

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
}

/**
 * Sends one user message and returns the text of the answer. A refusal or a cut-off
 * answer is logged and yields whatever text there is; callers already treat text
 * without usable JSON as "no result".
 */
export async function askClaude(
  anthropic: Pick<Anthropic, "messages">,
  { label, model = CLAUDE_MODEL, content, effort, maxTokens }: AskClaudeOptions,
): Promise<string> {
  const message = await anthropic.messages.create({
    model,
    max_tokens: maxTokens,
    thinking: { type: "adaptive" },
    output_config: { effort },
    messages: [{ role: "user", content }],
  })

  if (message.stop_reason !== "end_turn") {
    console.warn(`claude-proxy: ${label} stopped with ${message.stop_reason}`)
  }

  return message.content
    .flatMap((block) => (block.type === "text" ? [block.text] : []))
    .join("")
}
