import { NextResponse } from "next/server";
import { supportedLanguages } from "@/lib/languages";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const key = process.env.SARVAM_API_KEY;
  if (!key) return NextResponse.json({ error: "Voice transcription is unavailable until SARVAM_API_KEY is configured. You can paste the transcript instead." }, { status: 503 });
  const form = await request.formData();
  const audio = form.get("audio");
  const language = String(form.get("language") ?? "auto");
  if (!(audio instanceof File) || audio.size === 0) return NextResponse.json({ error: "Choose or record an audio clip first." }, { status: 400 });
  if (audio.size > 15 * 1024 * 1024) return NextResponse.json({ error: "Audio must be 15 MB or smaller." }, { status: 413 });

  const sarvamForm = new FormData();
  sarvamForm.append("file", audio, audio.name || "enquiry.webm");
  sarvamForm.append("model", "saaras:v4");
  sarvamForm.append("mode", "transcribe");
  if (language !== "auto" && supportedLanguages.some((item) => item.code === language)) sarvamForm.append("language_code", language);
  try {
    const response = await fetch("https://api.sarvam.ai/speech-to-text", {
      method: "POST",
      headers: { "api-subscription-key": key },
      body: sarvamForm,
      cache: "no-store",
    });
    const payload = await response.json();
    if (!response.ok) return NextResponse.json({ error: "Sarvam could not transcribe this recording. Try again or paste the words." }, { status: response.status === 429 ? 429 : 502 });
    return NextResponse.json({ transcript: payload.transcript ?? "", language: payload.language_code ?? language });
  } catch {
    return NextResponse.json({ error: "Speech service is temporarily unavailable. Paste the transcript to continue." }, { status: 502 });
  }
}
