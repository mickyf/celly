// supabase/functions/health/index.ts
// Public endpoint for an uptime monitor: 200 when the database answers, else 503.
import 'jsr:@supabase/functions-js@2.121.0/edge-runtime.d.ts'
import { checkDatabase } from "./checkDatabase.ts"

Deno.serve(async (req) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } })
  }

  const healthy = await checkDatabase(
    Deno.env.get("SUPABASE_URL"),
    Deno.env.get("SUPABASE_ANON_KEY"),
  )

  return new Response(
    req.method === "HEAD" ? null : JSON.stringify({ status: healthy ? "ok" : "error" }),
    {
      status: healthy ? 200 : 503,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    },
  )
})
