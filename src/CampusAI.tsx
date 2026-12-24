import React, { useEffect, useRef, useState } from "react";
import { Sparkles, X, Send, Mic, MicOff, MapPin, Search, Compass } from "lucide-react";
import { LinesSkeleton } from "./ui/Skeleton";

// Point this at your backend. In dev with a proxy (Vite/CRA) "/api/ai/chat"
// is fine as-is; in prod set VITE_CAMPUSAI_API_URL to the deployed backend.
const API_URL =
  (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_CAMPUSAI_API_URL) ||
  "/api/ai/chat";

const FALLBACK_MESSAGE =
  "CampusAI is temporarily unavailable. You can still use Search and Filters to find a space.";

const SUGGESTED_PROMPTS = [
  { icon: Search, text: "Find a study space" },
  { icon: Compass, text: "Where is the library?" },
  { icon: MapPin, text: "Find an available room" },
];

// Browser speech-to-text needs a language hint; Gemini itself detects and
// replies in whatever language the resulting text is in, so this selector
// only steers recognition, not the assistant's reply language.
const SPEECH_LANGS = [
  { code: "en-US", label: "EN" },
  { code: "hi-IN", label: "हि" },
  { code: "pa-IN", label: "ਪਾ" },
];

function getSpeechRecognitionCtor() {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

/**
 * CampusAI — the single centralized AI assistant for the whole app.
 *
 * Props:
 * - buildContext(): () => object
 *     Builds the campus-data snapshot (rooms + live status, day/time,
 *     the student's free windows) to send with each message. The caller
 *     owns this so CampusAI never has its own copy of app state to drift
 *     out of sync — it only ever sees what the app hands it right now.
 * - onViewSpace(roomId): (string) => void
 *     Called when the student taps a "View Space" action button. Wire this
 *     to whatever already shows/filters a room in the existing Find tab —
 *     CampusAI does not implement its own room view.
 */
export default function CampusAI({ buildContext, onViewSpace }) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "Hey, I'm CampusAI. Ask me to find a space, check what's free right now, or point you to a building — in English, Hindi, or Punjabi.",
      actions: [],
    },
  ]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [speechLang, setSpeechLang] = useState("en-US");
  const recognitionRef = useRef(null);
  const scrollRef = useRef(null);
  const speechSupported = !!getSpeechRecognitionCtor();

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, open, loading]);

  // Stop any live recognition if the panel closes, so we never listen
  // in the background.
  useEffect(() => {
    if (!open) recognitionRef.current?.stop?.();
  }, [open]);

  async function send(overrideText) {
    const trimmed = (overrideText ?? input).trim();
    if (!trimmed || loading) return;
    setInput("");
    const nextMessages = [...messages, { role: "user", text: trimmed, actions: [] }];
    setMessages(nextMessages);
    setLoading(true);
    try {
      const history = nextMessages.slice(-8).map((m) => ({ role: m.role, text: m.text }));
      const context = typeof buildContext === "function" ? buildContext() : {};
      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: trimmed, context, history }),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
      const data = await res.json();
      if (!data || typeof data.reply !== "string" || !data.reply.trim()) {
        throw new Error("empty reply");
      }
      setMessages((m) => [...m, { role: "assistant", text: data.reply, actions: data.actions || [] }]);
    } catch {
      setMessages((m) => [...m, { role: "assistant", text: FALLBACK_MESSAGE, actions: [], isFallback: true }]);
    } finally {
      setLoading(false);
    }
  }

  function toggleListening() {
    const SR = getSpeechRecognitionCtor();
    if (!SR) return;
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }
    // Permission is requested by the browser right here, on tap — never
    // ahead of time, and recognition stops itself after one utterance
    // instead of listening continuously.
    const recognition = new SR();
    recognition.lang = speechLang;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onstart = () => setListening(true);
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) send(transcript);
    };
    recognitionRef.current = recognition;
    recognition.start();
  }

  function handleAction(action) {
    if (action.type === "view_space" && action.roomId && onViewSpace) {
      onViewSpace(action.roomId);
      setOpen(false);
    }
  }

  return (
    <>
      {!open && (
        <button type="button" onClick={() => setOpen(true)} aria-label="Ask CampusAI" className="ai-trigger">
          <span className="ai-ic" aria-hidden="true"><Sparkles size={14} /></span>
          Ask CampusAI
        </button>
      )}

      {open && (
        <div role="dialog" aria-modal="true" aria-label="CampusAI chat" onClick={() => setOpen(false)} className="ai-wrap">
          <div onClick={(e) => e.stopPropagation()} className="ai-panel">
            <div className="ai-head">
              <div className="ai-title">
                <span className="ai-ic" aria-hidden="true"><Sparkles size={14} /></span>
                <div><b>CampusAI</b><small>English · हिन्दी · ਪੰਜਾਬੀ</small></div>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="sheet-close"><X size={16} /></button>
            </div>

            <div ref={scrollRef} className="ai-msgs" aria-live="polite">
              {messages.map((m, i) => (
                <div key={i} className={`ai-msg ${m.role}${m.isFallback ? " fallback" : ""}`}>
                  <div className="ai-bubble">{m.text}</div>
                  {m.actions?.length > 0 && (
                    <div className="ai-actions">
                      {m.actions.map((a, j) => (
                        <button key={j} type="button" onClick={() => handleAction(a)} className="btn btn-ghost btn-xs">
                          <MapPin size={11} /> {a.label || "View space"}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {loading && (
                <div className="ai-msg assistant"><LinesSkeleton label="CampusAI is thinking" className="ai-bubble sk-bubble" /></div>
              )}
            </div>

            {messages.length <= 1 && (
              <div className="ai-suggest">
                {SUGGESTED_PROMPTS.map((p, i) => {
                  const Icon = p.icon;
                  return (
                    <button key={i} type="button" onClick={() => send(p.text)} className="chip"><Icon size={13} /> {p.text}</button>
                  );
                })}
              </div>
            )}

            <div className="ai-input">
              {speechSupported && (
                <select value={speechLang} onChange={(e) => setSpeechLang(e.target.value)} aria-label="Speech language" className="ai-lang">
                  {SPEECH_LANGS.map((l) => (
                    <option key={l.code} value={l.code}>{l.label}</option>
                  ))}
                </select>
              )}
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") send();
                }}
                placeholder="Ask CampusAI anything…"
                aria-label="Message CampusAI"
                className="input"
              />
              {speechSupported && (
                <button type="button" onClick={toggleListening} aria-label={listening ? "Stop listening" : "Speak"} className={`btn btn-ghost btn-icon ai-mic${listening ? " on" : ""}`}>
                  {listening ? <MicOff size={16} /> : <Mic size={16} />}
                </button>
              )}
              <button type="button" onClick={() => send()} disabled={loading || !input.trim()} aria-label="Send" className="btn btn-amber btn-icon">
                <Send size={16} />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
