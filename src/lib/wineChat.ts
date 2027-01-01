import { FunctionsHttpError } from '@supabase/supabase-js'
import type { Json, Tables } from '../types/database'
import { supabase } from './supabase'

export interface ChatSource {
  url: string
  title: string
}

const ERROR_CODES = ['key', 'refused', 'unsaved', 'unavailable'] as const
/** Same as in `supabase/functions/wine-chat/chat.ts`. */
export type ChatErrorCode = (typeof ERROR_CODES)[number]

export type ChatEvent =
  | { type: 'search'; query: string }
  | { type: 'text'; text: string }
  | { type: 'done'; sources: ChatSource[] }
  | { type: 'error'; code: ChatErrorCode }

/** A question with its answer, which may still be on its way. */
export interface ChatTurn {
  id: string
  question: string
  answer: string
  searches: string[]
  sources: ChatSource[]
  status: 'asking' | 'done' | 'failed'
  error: ChatErrorCode | null
}

export const newTurn = (question: string, id: string = crypto.randomUUID()): ChatTurn => ({
  id,
  question,
  answer: '',
  searches: [],
  sources: [],
  status: 'asking',
  error: null,
})

export function applyChatEvent(turn: ChatTurn, event: ChatEvent): ChatTurn {
  switch (event.type) {
    case 'search':
      return { ...turn, searches: [...turn.searches, event.query] }
    case 'text':
      return { ...turn, answer: turn.answer + event.text }
    case 'done':
      return { ...turn, status: 'done', sources: event.sources }
    case 'error':
      // The answer is complete, it is only missing from the history.
      return { ...turn, status: event.code === 'unsaved' ? 'done' : 'failed', error: event.code }
  }
}

export function turnFromRow(row: Pick<Tables<'chat_turns'>, 'id' | 'question' | 'answer' | 'sources'>): ChatTurn {
  return { ...newTurn(row.question, row.id), answer: row.answer, sources: parseSources(row.sources), status: 'done' }
}

/** Only web addresses, because they become links. */
function parseSources(value: Json | undefined): ChatSource[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((source) => {
    const { url, title } = (source ?? {}) as { url?: unknown; title?: unknown }
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return []
    return [{ url, title: typeof title === 'string' && title ? title : url }]
  })
}

function parseEvent(json: string): ChatEvent | null {
  const event = JSON.parse(json) as { type?: string; query?: string; text?: string; sources?: Json; code?: string }
  switch (event.type) {
    case 'search':
      return { type: 'search', query: event.query ?? '' }
    case 'text':
      return { type: 'text', text: event.text ?? '' }
    case 'done':
      return { type: 'done', sources: parseSources(event.sources) }
    case 'error':
      return { type: 'error', code: ERROR_CODES.find((code) => code === event.code) ?? 'unavailable' }
    default:
      // Sent by a newer version of the function.
      return null
  }
}

/** Reads the events of the answer as they arrive; network packets can end anywhere. */
export async function* readChatEvents(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatEvent> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return
    buffer += decoder.decode(value, { stream: true })
    const messages = buffer.split('\n\n')
    buffer = messages.pop() ?? ''
    for (const message of messages) {
      const event = message.startsWith('data: ') ? parseEvent(message.slice(6)) : null
      if (event) yield event
    }
  }
}

interface Question {
  conversationId: string
  turnId: string
  question: string
  language: string
}

/** Asks the `wine-chat` function. Throws if the connection breaks before the answer is complete. */
export async function* askCelly(question: Question): AsyncGenerator<ChatEvent> {
  const { data, error } = await supabase.functions.invoke('wine-chat', { body: question })
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const body = await (error.context as Response).json().catch(() => null)
      if (body?.code === 'key') {
        yield { type: 'error', code: 'key' }
        return
      }
    }
    throw error
  }
  for await (const event of readChatEvents((data as Response).body!)) {
    yield event
    if (event.type === 'done' || event.type === 'error') return
  }
  throw new Error('The chat answer ended early')
}

const WINE_LINK = /^wine:([0-9a-f]{8})$/i

/** The wine a link in an answer stands for, see `wineRef()` in the edge function. */
export function findLinkedWine<T extends { id: string }>(href: string | undefined, wines: T[]): T | undefined {
  const ref = href?.match(WINE_LINK)?.[1].toLowerCase()
  return ref ? wines.find((wine) => wine.id.startsWith(ref)) : undefined
}

const WISH_LINK = /\[([^\]]+)\]\(wish:new(?:\s+"([^"]*)")?\)/g

/** The wines Claude suggests buying, with their full names. */
export const findWishes = (answer: string): string[] => [
  ...new Set([...answer.matchAll(WISH_LINK)].map(([, text, fullName]) => (fullName || text).trim())),
]

/** Hides a link that is still being written, so its code doesn't flash up. */
export const withoutOpenLink = (answer: string) => answer.replace(/\[[^\]]*(\]|\]\([^)]*)?$/, '')
