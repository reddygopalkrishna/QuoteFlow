"use client";

import { Mic, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { languageCode, languageName, supportedLanguages } from "@/lib/languages";
import { post } from "./DeskUI";

export function EnquiryForm({ voiceEnabled, close, onCreate }: { voiceEnabled: boolean; close: () => void; onCreate: (id: string) => void }) {
  const [message, setMessage] = useState("");
  const [retailer, setRetailer] = useState("");
  const [language, setLanguage] = useState("English");
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");
  const prior = useRef<{ data: string; id: string }>(null);
  const recordingRef = useRef<{ recorder: MediaRecorder; stream: MediaStream; timer: number }>(null);

  function stopRecording(discard = false) {
    const current = recordingRef.current;
    if (!current) return;
    window.clearTimeout(current.timer);
    if (discard) current.recorder.onstop = null;
    if (current.recorder.state !== "inactive") current.recorder.stop();
    current.stream.getTracks().forEach((track) => track.stop());
    recordingRef.current = null;
  }

  useEffect(() => () => stopRecording(true), []);

  async function record() {
    if (recording) { stopRecording(); return; }
    setError("");
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError("This browser cannot record audio. Paste or type the enquiry.");
      return;
    }
    setBusy(true);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = ["audio/webm", "audio/mp4", "audio/ogg"].find((format) => MediaRecorder.isTypeSupported(format));
      const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => chunks.push(event.data);
      recorder.onstop = async () => {
        setRecording(false);
        setBusy(true);
        const format = recorder.mimeType.split(";")[0] || "audio/webm";
        const form = new FormData();
        form.set("audio", new Blob(chunks, { type: format }), `enquiry.${format.split("/")[1]}`);
        form.set("language", language === "Auto detect" ? "auto" : languageCode(language));
        try {
          const result = await post<{ transcript: string; language: string }>("/api/speech/transcribe", form);
          setMessage((text) => [text, result.transcript].filter(Boolean).join("\n").slice(0, 5000));
          if (language === "Auto detect") setLanguage(languageName(result.language));
        } catch (error) { setError((error as Error).message); }
        finally { setBusy(false); }
      };
      recorder.start();
      recordingRef.current = { recorder, stream, timer: window.setTimeout(() => stopRecording(), 29_000) };
      setRecording(true);
    } catch {
      stream?.getTracks().forEach((track) => track.stop());
      setError("Microphone unavailable. Paste or type the enquiry.");
    } finally { setBusy(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = { retailer: retailer.trim(), message: message.trim(), language };
    const key = JSON.stringify(data);
    if (prior.current?.data !== key) prior.current = { data: key, id: crypto.randomUUID() };
    setBusy(true);
    setError("");
    try {
      const result = await post<{ id: string }>("/api/enquiries/process", { ...data, requestId: prior.current.id });
      setMessage("");
      setRetailer("");
      prior.current = null;
      onCreate(result.id);
    } catch (error) { setError((error as Error).message); }
    finally { setBusy(false); }
  }

  return <form className="capture-form" onSubmit={submit}>
    <div className="dialog-title"><h2>New enquiry</h2><button type="button" className="quiet-button" aria-label="Close"
      disabled={busy} onClick={() => { stopRecording(true); setRecording(false); close(); }}><X size={17} /></button></div>
    <div className="field-grid">
      <label>Retailer or company<input required maxLength={120} value={retailer} onChange={(event) => setRetailer(event.target.value)} /></label>
      <label>Enquiry language<select disabled={recording} value={language} onChange={(event) => setLanguage(event.target.value)}>
        {voiceEnabled && <option>Auto detect</option>}
        {supportedLanguages.map((item) => <option key={item.code}>{item.name}</option>)}
      </select></label>
    </div>
    <label>Retailer message<textarea required minLength={2} maxLength={5000} rows={5} value={message}
      placeholder="Paste or type the request, including quantities and product details." onChange={(event) => setMessage(event.target.value)} /></label>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="form-actions">
      {voiceEnabled && <button type="button" className="secondary-button" disabled={busy} onClick={record}><Mic size={16} aria-hidden="true" />{recording ? "Stop recording" : "Record voice"}</button>}
      <button className="primary-button" type="submit" disabled={busy || recording}>{busy ? "Working…" : "Capture enquiry"}</button>
    </div>
    {voiceEnabled && <small className="muted">Text and recordings may be processed by Sarvam AI. Recordings are limited to 29 seconds.</small>}
  </form>;
}
