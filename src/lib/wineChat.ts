import { FunctionsHttpError } from '@supabase/supabase-js'
import type { Json, Tables } from '../types/database'
import { requireUserId } from './currentUser'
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

/** With the file endings they are stored under. */
export const CHAT_IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
}
/** Same as in the edge function. */
export const MAX_CHAT_IMAGES = 3

/** A photo sent with a question: a file while it is new, later the path in the storage. */
export type ChatImage = File | string

/** A question with its answer, which may still be on its way. */
export interface ChatTurn {
  id: string
  /** Empty if only photos were sent. */
  question: string
  images: ChatImage[]
  answer: string
  searches: string[]
  sources: ChatSource[]
  status: 'asking' | 'done' | 'failed'
  error: ChatErrorCode | null
}

export const newTurn = (question: string, images: ChatImage[] = [], id: string = crypto.randomUUID()): ChatTurn => ({
  id,
  question,
  images,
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

export function turnFromRow(row: Pick<Tables<'chat_turns'>, 'id' | 'question' | 'images' | 'answer' | 'sources'>): ChatTurn {
  return { ...newTurn(row.question, row.images, row.id), answer: row.answer, sources: parseSources(row.sources), status: 'done' }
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
  /** Paths from `uploadChatImages()`. */
  images: string[]
  language: string
}

const chatFolder = (userId: string, conversationId: string) => `${userId}/chat/${conversationId}`

/** Stores the new photos of a question and returns the paths of all. Trying again replaces them. */
export async function uploadChatImages(conversationId: string, turnId: string, images: ChatImage[]): Promise<string[]> {
  if (images.length === 0) return []
  const userId = await requireUserId()
  return Promise.all(
    images.map(async (image, index) => {
      if (typeof image === 'string') return image
      const path = `${chatFolder(userId, conversationId)}/${turnId}-${index}.${CHAT_IMAGE_TYPES[image.type]}`
      const { error } = await supabase.storage.from('wine-images').upload(path, image, { upsert: true })
      if (error) throw error
      return path
    }),
  )
}

export async function deleteChatImages(conversationId: string): Promise<void> {
  const folder = chatFolder(await requireUserId(), conversationId)
  const bucket = supabase.storage.from('wine-images')
  const { data, error } = await bucket.list(folder)
  if (error) throw error
  if (data.length === 0) return
  const { error: removeError } = await bucket.remove(data.map(({ name }) => `${folder}/${name}`))
  if (removeError) throw removeError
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
