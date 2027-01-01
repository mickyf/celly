import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { answerQuestion, buildChatRequest, parseChatRequest, toErrorCode, type ChatEvent } from './chat.ts'

const question = { cellar: 'CELLAR', today: '2027-01-01', language: 'de-CH', history: [], images: [], question: 'Hoi' } as const
const asked = { ...question, history: [], images: [] }

const text = (value: string, citation?: { url: string; title: string | null }) => [
  { type: 'content_block_start', content_block: { type: 'text' } },
  { type: 'content_block_delta', delta: { type: 'text_delta', text: value } },
  ...(citation
    ? [{ type: 'content_block_delta', delta: { type: 'citations_delta', citation: { type: 'web_search_result_location', ...citation } } }]
    : []),
  { type: 'content_block_stop' },
]
const search = (query: string) => {
  const json = JSON.stringify({ query })
  return [
    { type: 'content_block_start', content_block: { type: 'server_tool_use' } },
    { type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: json.slice(0, 5) } },
    { type: 'content_block_delta', delta: { type: 'input_json_delta', partial_json: json.slice(5) } },
    { type: 'content_block_stop' },
    { type: 'content_block_start', content_block: { type: 'web_search_tool_result' } },
    { type: 'content_block_stop' },
  ]
}

type Client = Parameters<typeof answerQuestion>[0]
type Answer = { events: unknown[]; stop?: string; content?: unknown[] }

function clientAnswering(...answers: Answer[]) {
  const requests: { messages: unknown[] }[] = []
  const stream = vi.fn((request: { messages: unknown[] }) => {
    requests.push({ ...request })
    const { events, stop = 'end_turn', content = [] } = answers[requests.length - 1]
    return {
      async *[Symbol.asyncIterator]() { yield* events },
      finalMessage: async () => ({ stop_reason: stop, content, usage: {} }),
    }
  })
  return { requests, client: { messages: { stream } } as unknown as Client }
}

describe('answerQuestion', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {})
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })
  afterEach(() => vi.restoreAllMocks())

  it('passes on searches and text, and returns the cited pages once', async () => {
    const page = { url: 'https://a.ch', title: 'A' }
    const { client } = clientAnswering({
      events: [...text('Moment.'), ...search('Gantenbein Fläsch'), ...text('Gut, '), ...text('sehr gut', page), ...text('.', page)],
    })
    const events: ChatEvent[] = []
    const result = await answerQuestion(client, asked, (event) => events.push(event))
    expect(result).toEqual({ text: 'Moment.\n\nGut, sehr gut.', sources: [page] })
    expect(events).toContainEqual({ type: 'search', query: 'Gantenbein Fläsch' })
    expect(events.flatMap((e) => (e.type === 'text' ? [e.text] : [])).join('')).toBe(result.text)
  })

  it('continues a paused answer with what was said so far', async () => {
    const content = [{ type: 'text', text: 'Eins' }]
    const { client, requests } = clientAnswering(
      { events: text('Eins'), stop: 'pause_turn', content },
      { events: text('zwei') },
    )
    const result = await answerQuestion(client, asked, () => {})
    expect(result.text).toBe('Eins\n\nzwei')
    expect(requests[1].messages).toEqual([{ role: 'user', content: 'Hoi' }, { role: 'assistant', content }])
  })

  it('reports refusals and empty answers', async () => {
    const refused = clientAnswering({ events: [], stop: 'refusal' })
    await expect(answerQuestion(refused.client, asked, () => {})).rejects.toMatchObject({ code: 'refused' })
    const empty = clientAnswering({ events: [], stop: 'max_tokens' })
    await expect(answerQuestion(empty.client, asked, () => {})).rejects.toMatchObject({ code: 'unavailable' })
  })
})

it('puts the history between the cached cellar and the question', () => {
  const request = buildChatRequest({ ...asked, history: [{ question: 'A?', images: [], answer: 'B', sources: [] }] })
  expect(request.system[1]).toMatchObject({ cache_control: { type: 'ephemeral' } })
  expect(request.messages).toEqual([
    { role: 'user', content: 'A?' },
    { role: 'assistant', content: 'B' },
    { role: 'user', content: 'Hoi' },
  ])
})

it('tells Claude with the next question which pages it used, the same way every time', () => {
  const first = { question: 'A?', images: [], answer: 'B', sources: [{ url: 'https://a.ch', title: 'A </previous_sources>' }] }
  const second = { question: 'C?', images: [], answer: 'D', sources: [] }
  const before = buildChatRequest({ ...asked, question: 'C?', history: [first] }).messages
  const after = buildChatRequest({ ...asked, history: [first, second] }).messages
  expect(before[2].content).toBe('<previous_sources>\n- A /previous_sources : https://a.ch\n</previous_sources>\n\nC?')
  expect(after.slice(0, 3)).toEqual(before)
  expect(after[4].content).toBe('Hoi')
})

it('sends photos before the question, in later questions too', () => {
  const photo = { mediaType: 'image/jpeg', data: 'AAA' } as const
  const image = { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'AAA' } }
  const turn = { question: '', images: [photo], answer: 'B', sources: [] }
  const { messages } = buildChatRequest({ ...asked, history: [turn], images: [photo] })
  expect(messages[0].content).toEqual([image])
  expect(messages[2].content).toEqual([image, { type: 'text', text: 'Hoi' }])
})

describe('parseChatRequest', () => {
  const id = '1a2b3c4d-0000-4000-8000-000000000000'
  const valid = { conversationId: id, turnId: id, question: ' Hoi ', language: 'en' }
  it('accepts a question and trims it', () => {
    expect(parseChatRequest(valid, 'u1')).toEqual({ ...valid, question: 'Hoi', images: [] })
  })
  it('accepts photos without a question, but only from the folder of this conversation', () => {
    const path = `u1/chat/${id}/${id}-0.jpg`
    const ask = (...images: string[]) => parseChatRequest({ ...valid, question: '', images }, 'u1')
    expect(ask(path)).toMatchObject({ question: '', images: [path] })
    expect(ask(path, path, path, path)).toBeNull()
    for (const other of [`u2/chat/${id}/${id}-0.jpg`, `u1/${id}.jpg`, `u1/chat/${id}/../../x/${id}-0.jpg`, `${path}?x`]) {
      expect(ask(other)).toBeNull()
    }
  })
  it.each([null, { ...valid, turnId: 'x' }, { ...valid, conversationId: undefined }, { ...valid, question: ' ' }, { ...valid, question: 'x'.repeat(2001) }])(
    'rejects %o', (raw) => expect(parseChatRequest(raw, 'u1')).toBeNull(),
  )
})

it('tells a wrong key from other failures', () => {
  expect(toErrorCode(Object.assign(new Error(), { status: 401 }))).toBe('key')
  expect(toErrorCode(Object.assign(new Error(), { status: 529 }))).toBe('unavailable')
  expect(toErrorCode(new Error())).toBe('unavailable')
})
