import { supportedLanguages } from "@/lib/languages";
import { errorResponse, sameOrigin } from "@/lib/http";
import { workspaceAccess } from "@/lib/supabase/workspace";

export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: "Invalid request origin." }, { status: 403 });
  try {
    const { user, workspace } = await workspaceAccess();
    if (!user || !workspace) return Response.json({ error: "Sign in to transcribe an enquiry." }, { status: 401 });
    const key = process.env.SARVAM_API_KEY;
    if (!key) return Response.json({ error: "Voice transcription is unavailable. Paste or type the enquiry instead." }, { status: 503 });
    const form = await request.formData().catch(() => null);
    const audio = form?.get("audio");
    const language = String(form?.get("language") ?? "auto");
    if (!(audio instanceof File) || audio.size === 0 || !audio.type.startsWith("audio/")) return Response.json({ error: "Record an audio clip first." }, { status: 400 });
    if (audio.size > 4_000_000) return Response.json({ error: "Record a shorter clip under 4 MB." }, { status: 413 });
    const body = new FormData();
    body.append("file", audio);
    body.append("model", "saaras:v4");
    body.append("mode", "transcribe");
    if (supportedLanguages.some((item) => item.code === language)) body.append("language_code", language);
    const response = await fetch("https://api.sarvam.ai/speech-to-text", {
      method: "POST", headers: { "api-subscription-key": key }, body,
      signal: AbortSignal.timeout(15_000), cache: "no-store",
    }).catch(() => null);
    if (!response?.ok) return Response.json({ error: "Transcription is unavailable. You can paste the enquiry while you wait." }, { status: response?.status === 429 ? 429 : 502 });
    const payload = await response.json();
    if (typeof payload.transcript !== "string" || !payload.transcript.trim()) return Response.json({ error: "No speech was recognized. Try again or type the enquiry." }, { status: 422 });
    return Response.json({ transcript: payload.transcript, language: payload.language_code ?? language });
  } catch (error) {
    return errorResponse(error);
  }
}
