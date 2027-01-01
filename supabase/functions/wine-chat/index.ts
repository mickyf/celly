// supabase/functions/wine-chat/index.ts
import "jsr:@supabase/functions-js@2.121.0/edge-runtime.d.ts"
import { Buffer } from "node:buffer"
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.121.0"
import { buildCorsHeaders, identifyCaller } from "../_shared/caller.ts"
import { type CellarSources, describeCellar } from "./cellar.ts"
import {
  answerQuestion,
  ChatError,
  type ChatEvent,
  type ChatImage,
  type ChatRequest,
  parseChatRequest,
  type Source,
  type Turn,
  toErrorCode,
} from "./chat.ts"

// Edge Functions are stopped after 150 seconds; this leaves time to save the answer.
const ANSWER_TIMEOUT_MS = 130_000
const MAX_HISTORY = 20
const TITLE_LENGTH = 100
/** Photos of earlier questions go along as well, so that Claude can look at them again. */
const MAX_HISTORY_IMAGES = 9
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const IMAGE_TITLE = { "de-CH": "Foto", en: "Photo" }

// Provided by Supabase, but missing in its types.
declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void }

Deno.serve(async (req) => {
  const corsHeaders = buildCorsHeaders(req)
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders })

  const fail = (status: number, error: string) =>
    new Response(JSON.stringify({ error }), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    })

  try {
    const caller = await identifyCaller(req, corsHeaders)
    if (caller instanceof Response) return caller
    const { supabase, userId, anthropic } = caller

    const request = parseChatRequest(await req.json().catch(() => null), userId)
    if (!request) return fail(400, "Invalid request")

    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>()
    const writer = writable.getWriter()
    const encoder = new TextEncoder()
    // The app may be gone, for example because the phone was locked. The answer is saved anyway.
    const emit = (event: ChatEvent) => {
      writer.write(encoder.encode(`data: ${JSON.stringify(event)}\n\n`)).catch(() => {})
    }

    const work = async () => {
      try {
        const saved = await findTurn(supabase, request.turnId)
        if (saved) {
          emit({ type: "text", text: saved.answer })
          emit({ type: "done", sources: saved.sources })
          return
        }
        const signal = AbortSignal.timeout(ANSWER_TIMEOUT_MS)
        const [history, cellar, images] = await Promise.all([
          loadHistory(supabase, request.conversationId),
          loadCellar(supabase),
          Promise.all(request.images.map((path) => loadImage(supabase, path))),
        ])
        const { text, sources } = await answerQuestion(
          anthropic,
          {
            cellar: describeCellar(cellar),
            today: new Date().toISOString().slice(0, 10),
            language: request.language,
            history,
            question: request.question,
            images,
          },
          emit,
          signal,
        )
        await saveTurn(supabase, userId, request, text, sources)
        emit({ type: "done", sources })
      } catch (error) {
        console.error("Error in wine-chat:", error)
        emit({ type: "error", code: toErrorCode(error) })
      } finally {
        await writer.close().catch(() => {})
      }
    }
    EdgeRuntime.waitUntil(work())

    return new Response(readable, {
      headers: { ...corsHeaders, "Content-Type": "text/event-stream", "Cache-Control": "no-store" },
    })
  } catch (error) {
    console.error("Error in wine-chat:", error)
    return fail(500, "Internal server error")
  }
})

/** All queries run as the user, so row level security limits them to their own data. */
async function findTurn(supabase: SupabaseClient, id: string): Promise<{ answer: string; sources: Source[] } | null> {
  const { data, error } = await supabase.from("chat_turns").select("answer, sources").eq("id", id).maybeSingle()
  if (error) throw error
  return data
}

async function loadHistory(supabase: SupabaseClient, conversationId: string): Promise<Turn[]> {
  const { data, error } = await supabase
    .from("chat_turns")
    .select("question, answer, sources, images")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(MAX_HISTORY)
  if (error) throw error

  let room = MAX_HISTORY_IMAGES
  const newestFirst: Turn[] = []
  for (const turn of data) {
    const paths: string[] = turn.images.slice(0, room)
    room -= paths.length
    // A photo that is gone must not end the conversation.
    const images = await Promise.all(paths.map((path) =>
      loadImage(supabase, path).catch((error) => {
        console.warn("wine-chat: photo of an earlier question is missing", error)
        return null
      })
    ))
    newestFirst.push({ ...turn, images: images.filter((image) => image !== null) })
  }
  return newestFirst.reverse()
}

async function loadImage(supabase: SupabaseClient, path: string): Promise<ChatImage> {
  const { data, error } = await supabase.storage.from("wine-images").download(path)
  if (error) throw error
  if (data.size > MAX_IMAGE_BYTES) throw new Error("Photo is too large")
  const extension = path.split(".").pop()
  return {
    mediaType: extension === "png" || extension === "gif" || extension === "webp" ? `image/${extension}` : "image/jpeg",
    data: Buffer.from(await data.arrayBuffer()).toString("base64"),
  }
}

async function loadCellar(supabase: SupabaseClient): Promise<CellarSources> {
  const yearAgo = new Date()
  yearAgo.setFullYear(yearAgo.getFullYear() - 1)
  const [wines, wineries, tastingNotes, withdrawals, ideas, pairings, profile] = await Promise.all([
    supabase.from("wines").select(
      "id, name, vintage, wine_type, grapes, region, winery_id, quantity, price, bottle_size, drink_window_start, drink_window_end",
    ),
    supabase.from("wineries").select("id, name, country_code"),
    supabase.from("tasting_notes").select("wine_id, rating, notes").order("tasted_at", { ascending: false }),
    supabase.from("stock_movements").select("wine_id, quantity")
      .eq("movement_type", "out").gte("movement_date", yearAgo.toISOString()),
    supabase.from("buying_ideas").select("wine, note, verdict")
      .in("verdict", ["interested", "rejected"]).order("created_at", { ascending: false }).order("position").limit(60),
    supabase.from("pairings").select("menu, recommendations, ratings")
      .neq("ratings", "{}").order("created_at", { ascending: false }).limit(50),
    supabase.from("user_settings").select("value").eq("key", "taste_profile").maybeSingle(),
  ])
  for (const { error } of [wines, wineries, tastingNotes, withdrawals, ideas, pairings, profile]) {
    if (error) throw error
  }
  const text = profile.data?.value?.text
  return {
    wines: wines.data ?? [],
    wineries: wineries.data ?? [],
    tastingNotes: tastingNotes.data ?? [],
    withdrawals: withdrawals.data ?? [],
    ideas: ideas.data ?? [],
    pairings: pairings.data ?? [],
    tasteProfile: typeof text === "string" ? text : null,
  }
}

async function saveTurn(
  supabase: SupabaseClient,
  userId: string,
  { conversationId, turnId, question, images, language }: ChatRequest,
  answer: string,
  sources: Source[],
) {
  const conversation = await supabase.from("chat_conversations").upsert(
    { id: conversationId, user_id: userId, title: question.slice(0, TITLE_LENGTH) || IMAGE_TITLE[language] },
    { onConflict: "id", ignoreDuplicates: true },
  )
  // The same question may have been answered twice after a lost connection; the first one stays.
  const turn = conversation.error ? conversation : await supabase.from("chat_turns").upsert(
    { id: turnId, conversation_id: conversationId, user_id: userId, question, images, answer, sources },
    { onConflict: "id", ignoreDuplicates: true },
  )
  if (turn.error) {
    console.error("wine-chat: failed to save the answer", turn.error)
    throw new ChatError("unsaved", turn.error.message)
  }
}
