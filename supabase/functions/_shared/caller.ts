import { createClient } from "npm:@supabase/supabase-js@2.121.0"
import Anthropic from "npm:@anthropic-ai/sdk@1.25.0"

const ALLOWED_ORIGINS = [
  "https://celly.pages.dev",
  "http://localhost:5173",
  // The next port Vite takes if the first one is in use
  "http://localhost:5174",
]

export function buildCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin") ?? ""
  const allowOrigin = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0]
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Vary": "Origin",
  }
}

/** Who is asking, or the response that turns them away. */
export async function identifyCaller(req: Request, corsHeaders: Record<string, string>) {
  const refuse = (status: number, body: Record<string, string>) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    })

  const authHeader = req.headers.get("Authorization")
  if (!authHeader) return refuse(401, { msg: "No JWT provided" })

  // Forward the caller's JWT so queries run as the user. Without this the client
  // acts as `anon`, and the user_settings RLS policy (auth.uid() = user_id) hides
  // the row.
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } },
  )

  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(authHeader.replace("Bearer ", ""))
  const userId = claimsData?.claims?.sub
  if (!userId || claimsError) return refuse(401, { msg: "Invalid JWT" })

  // Everyone uses their own key; there is deliberately no shared one.
  const { data: userSettings, error: settingsError } = await supabase
    .from("user_settings")
    .select("value")
    .eq("user_id", userId)
    .eq("key", "claude_api_key")
    .maybeSingle()
  if (settingsError) console.error("Failed to read per-user Claude key", settingsError)

  const apiKey = typeof userSettings?.value === "string" ? userSettings.value.trim() : ""
  if (!apiKey) {
    return refuse(400, {
      error: "Claude API key not configured. Please set your own key in Settings.",
      code: "key",
    })
  }
  return { supabase, userId, anthropic: new Anthropic({ apiKey }) }
}
