import { describe, expect, it, vi } from 'vitest'

vi.mock('./supabase', () => ({ supabase: {} }))

import {
  applyChatEvent,
  findLinkedWine,
  findWishes,
  newTurn,
  readChatEvents,
  turnFromRow,
  withoutOpenLink,
  type ChatEvent,
} from './wineChat'

const stream = (...chunks: Uint8Array[]) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      chunks.forEach((chunk) => controller.enqueue(chunk))
      controller.close()
    },
  })

async function read(...chunks: Uint8Array[]) {
  const events: ChatEvent[] = []
  for await (const event of readChatEvents(stream(...chunks))) events.push(event)
  return events
}

const encode = (...events: unknown[]) =>
  new TextEncoder().encode(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(''))

describe('readChatEvents', () => {
  it('reads events wherever the packets are cut, even inside an umlaut', async () => {
    const events = [{ type: 'text', text: 'Trinkreif für übermorgen' }, { type: 'done', sources: [] }]
    const bytes = encode(...events)
    for (let cut = 1; cut < bytes.length; cut++) {
      expect(await read(bytes.slice(0, cut), bytes.slice(cut))).toEqual(events)
    }
  })

  it('skips unknown events and sources that are no web addresses', async () => {
    const sources = [{ url: 'javascript:alert(1)', title: 'x' }, { url: 'https://a.ch', title: '' }]
    expect(await read(encode({ type: 'later' }, { type: 'done', sources }))).toEqual([
      { type: 'done', sources: [{ url: 'https://a.ch', title: 'https://a.ch' }] },
    ])
  })
})

describe('applyChatEvent', () => {
  it('builds up the answer', () => {
    const turn = ([
      { type: 'search', query: 'q' },
      { type: 'text', text: 'a' },
      { type: 'text', text: 'b' },
      { type: 'done', sources: [] },
    ] as ChatEvent[]).reduce(applyChatEvent, newTurn('?'))
    expect(turn).toMatchObject({ searches: ['q'], answer: 'ab', status: 'done', error: null })
  })

  it('keeps a complete answer that could not be saved', () => {
    expect(applyChatEvent(newTurn('?'), { type: 'error', code: 'unsaved' }).status).toBe('done')
    expect(applyChatEvent(newTurn('?'), { type: 'error', code: 'unavailable' }).status).toBe('failed')
  })
})

it('reads a saved turn', () => {
  expect(turnFromRow({ id: 'x', question: 'q', images: ['p'], answer: 'a', sources: [] })).toMatchObject({
    id: 'x', question: 'q', images: ['p'], answer: 'a', sources: [], status: 'done',
  })
})

it('finds the linked wine only by a complete code', () => {
  const wines = [{ id: '1a2b3c4d-0000' }]
  expect(findLinkedWine('wine:1a2b3c4d', wines)).toBe(wines[0])
  expect(findLinkedWine('wine:1a2b', wines)).toBeUndefined()
  expect(findLinkedWine('https://a.ch', wines)).toBeUndefined()
  expect(findLinkedWine(undefined, wines)).toBeUndefined()
})

it('collects suggested wines once, by their full name', () => {
  const answer =
    '**[Klettgau](wish:new "Markus Ruch Klettgau 2023")** und [Chölle](wish:new), nochmals [Klettgau](wish:new "Markus Ruch Klettgau 2023"), [da](wine:1a2b3c4d)'
  expect(findWishes(answer)).toEqual(['Markus Ruch Klettgau 2023', 'Chölle'])
})

it('hides only a link that is not complete yet', () => {
  const whole = 'Ihr [Sassi](wine:1a2b3c4d)'
  expect(withoutOpenLink(whole)).toBe(whole)
  for (let end = 5; end < whole.length; end++) expect(withoutOpenLink(whole.slice(0, end))).toBe('Ihr ')
})
