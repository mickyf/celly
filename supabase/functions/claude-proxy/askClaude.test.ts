import { afterEach, describe, expect, it, vi } from 'vitest'
import { askClaude, CLAUDE_MODEL, PAIRING_MODEL } from './askClaude.ts'

type Client = Parameters<typeof askClaude>[0]

function clientReturning(message: unknown) {
  const create = vi.fn().mockResolvedValue(message)
  return { create, client: { messages: { create } } as unknown as Client }
}

const options = { label: 'test', content: 'Hi', effort: 'low', maxTokens: 8000 } as const

describe('askClaude', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('never disables thinking and passes the effort explicitly', async () => {
    const { create, client } = clientReturning({ stop_reason: 'end_turn', content: [] })
    await askClaude(client, options)
    expect(create).toHaveBeenCalledWith({
      model: CLAUDE_MODEL,
      max_tokens: 8000,
      thinking: { type: 'adaptive' },
      output_config: { effort: 'low' },
      messages: [{ role: 'user', content: 'Hi' }],
    })
  })

  it('uses another model when asked to', async () => {
    const { create, client } = clientReturning({ stop_reason: 'end_turn', content: [] })
    await askClaude(client, { ...options, model: PAIRING_MODEL })
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ model: PAIRING_MODEL }))
  })

  it('returns only the text, skipping thinking blocks', async () => {
    const { client } = clientReturning({
      stop_reason: 'end_turn',
      content: [
        { type: 'thinking', thinking: '', signature: 's' },
        { type: 'text', text: '{"a":' },
        { type: 'text', text: '1}' },
      ],
    })
    expect(await askClaude(client, options)).toBe('{"a":1}')
  })

  it.each(['refusal', 'max_tokens'])('logs a %s stop and returns the remaining text', async (stop_reason) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { client } = clientReturning({ stop_reason, content: [] })
    expect(await askClaude(client, options)).toBe('')
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(stop_reason))
  })
})
