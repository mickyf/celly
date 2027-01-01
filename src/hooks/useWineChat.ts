import { useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { showMutationError } from '../lib/mutationError'
import { reportError } from '../lib/reportError'
import { supabase } from '../lib/supabase'
import {
  applyChatEvent,
  askCelly,
  deleteChatImages,
  newTurn,
  turnFromRow,
  uploadChatImages,
  type ChatEvent,
  type ChatTurn,
} from '../lib/wineChat'

const QUERY_KEY = ['chat_conversations']
const SHOWN_CONVERSATIONS = 50

/** The latest conversations, without their content. */
export const useConversations = (enabled: boolean) =>
  useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('chat_conversations')
        .select('id, title, updated_at')
        .order('updated_at', { ascending: false })
        .limit(SHOWN_CONVERSATIONS)
      if (error) throw error
      return data
    },
    enabled,
  })

export const useDeleteConversation = () => {
  const { t } = useTranslation('common')
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      // First, because without the conversation nobody would find them any more.
      await deleteChatImages(id)
      const { error } = await supabase.from('chat_conversations').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUERY_KEY }),
    onError: (error) => showMutationError(t, error, { hook: 'useDeleteConversation' }),
  })
}

interface Conversation {
  id: string
  turns: ChatTurn[]
}

const emptyConversation = (): Conversation => ({ id: crypto.randomUUID(), turns: [] })

/** The conversation on the screen. An answer still running when the user moves on ends up in the history. */
export const useWineChat = () => {
  const { t, i18n } = useTranslation('common')
  const queryClient = useQueryClient()
  const [conversation, setConversation] = useState(emptyConversation)
  // What was chosen last in the history, in case an earlier choice loads more slowly.
  const wanted = useRef<string | null>(null)

  const isAsking = conversation.turns.some((turn) => turn.status === 'asking')

  const ask = async (turn: ChatTurn) => {
    const { id: conversationId } = conversation
    wanted.current = null
    setConversation((current) => ({
      ...current,
      turns: [...current.turns.filter(({ id }) => id !== turn.id), turn],
    }))
    const apply = (event: ChatEvent) =>
      setConversation((current) =>
        current.id === conversationId
          ? { ...current, turns: current.turns.map((old) => (old.id === turn.id ? applyChatEvent(old, event) : old)) }
          : current,
      )
    try {
      const images = await uploadChatImages(conversationId, turn.id, turn.images)
      const question = { conversationId, turnId: turn.id, question: turn.question, images, language: i18n.language }
      for await (const event of askCelly(question)) apply(event)
    } catch (error) {
      reportError(error, { hook: 'useWineChat' })
      apply({ type: 'error', code: 'unavailable' })
    }
    void queryClient.invalidateQueries({ queryKey: QUERY_KEY })
  }

  const openConversation = useMutation({
    mutationFn: async (id: string): Promise<Conversation> => {
      wanted.current = id
      const { data, error } = await supabase
        .from('chat_turns')
        .select('id, question, images, answer, sources')
        .eq('conversation_id', id)
        .order('created_at')
      if (error) throw error
      return { id, turns: data.map(turnFromRow) }
    },
    onSuccess: (loaded) => {
      if (wanted.current === loaded.id) setConversation(loaded)
    },
    onError: (error) => showMutationError(t, error, { hook: 'useWineChat' }),
  })

  return {
    conversationId: conversation.id,
    turns: conversation.turns,
    isAsking,
    ask: (question: string, images: File[]) => void ask(newTurn(question, images)),
    /** With the same id, so that an answer finished in the meantime isn't paid twice. */
    retry: (turn: ChatTurn) => void ask(newTurn(turn.question, turn.images, turn.id)),
    openConversation,
    startNew: () => {
      wanted.current = null
      setConversation(emptyConversation())
    },
  }
}
