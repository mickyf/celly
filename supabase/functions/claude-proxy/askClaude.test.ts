import { afterEach, describe, expect, it, vi } from 'vitest'
import { CLAUDE_MODEL, PAIRING_MODEL } from '../_shared/claude.ts'
import { askClaude, askClaudeWithWeb } from './askClaude.ts'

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
    }, undefined)
  })

  it('does not retry when a time limit is set', async () => {
    const { create, client } = clientReturning({ stop_reason: 'end_turn', content: [] })
    await askClaude(client, { ...options, timeoutMs: 5000 })
    expect(create.mock.calls[0][1]).toEqual({ timeout: 5000, maxRetries: 0 })
  })

  it('uses another model when asked to', async () => {
    const { create, client } = clientReturning({ stop_reason: 'end_turn', content: [] })
    await askClaude(client, { ...options, model: PAIRING_MODEL })
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ model: PAIRING_MODEL }), undefined)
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

describe('askClaudeWithWeb', () => {
  const search = (...urls: string[]) => ({
    type: 'web_search_tool_result',
    content: urls.map((url) => ({ type: 'web_search_result', url, title: `T ${url}` })),
  })
  const text = (t: string) => ({ type: 'text', text: t })
  const clientWith = (...messages: unknown[]) => {
    const create = vi.fn()
    for (const message of messages) create.mockResolvedValueOnce(message)
    return { create, client: { messages: { create } } as unknown as Client }
  }

  it('returns the pages found and only the text after the last search', async () => {
    const { create, client } = clientWith({
      stop_reason: 'end_turn',
      content: [text('Let me search {'), search('https://a.ch', 'https://b.ch'), text('{"a":1}')],
    })
    const answer = await askClaudeWithWeb(client, { ...options, maxSearches: 3 })
    expect(answer.text).toBe('{"a":1}')
    expect([...answer.pages.keys()]).toEqual(['https://a.ch', 'https://b.ch'])
    expect(create.mock.calls[0][0].tools[0]).toMatchObject({ name: 'web_search', max_uses: 3 })
    // A retry would not fit into the time limit of the Edge Function.
    expect(create.mock.calls[0][1]).toMatchObject({ maxRetries: 0 })
  })

  it('continues a paused turn and keeps the pages from both parts', async () => {
    const paused = [search('https://a.ch')]
    const { create, client } = clientWith(
      { stop_reason: 'pause_turn', content: paused },
      { stop_reason: 'end_turn', content: [search('https://b.ch'), text('done')] },
    )
    const answer = await askClaudeWithWeb(client, { ...options, maxSearches: 3 })
    expect(answer.text).toBe('done')
    expect(answer.pages.size).toBe(2)
    expect(create.mock.calls[1][0].messages.at(-1)).toEqual({ role: 'assistant', content: paused })
  })

  it('survives a failed search', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { client } = clientWith({
      stop_reason: 'end_turn',
      content: [{ type: 'web_search_tool_result', content: { error_code: 'unavailable' } }, text('{}')],
    })
    expect(await askClaudeWithWeb(client, { ...options, maxSearches: 1 })).toEqual({ text: '{}', pages: new Map() })
  })
})
