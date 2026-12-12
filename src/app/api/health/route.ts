import { getSupabaseConfig } from "@/lib/supabase/config";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = getSupabaseConfig();
  const backend = config && await fetch(new URL("/auth/v1/health", config.url), {
    headers: { apikey: config.key },
    signal: AbortSignal.timeout(3000),
    cache: "no-store",
  }).catch(() => null);
  const ready = Boolean(backend?.ok);
  return Response.json({ status: ready ? "ready" : "unavailable" }, {
    status: ready ? 200 : 503, headers: { "Cache-Control": "no-store" },
  });
}
