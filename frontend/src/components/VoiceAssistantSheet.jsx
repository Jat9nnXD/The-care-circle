import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  IconAlert,
  IconCheck,
  IconMic,
  IconSend,
  IconSparkles,
  IconVolume,
  IconX,
} from "./Icons";

const QUICK_CHIPS = [
  { label: "I took my BP tablet", lang: "en-IN" },
  { label: "I am feeling fine", lang: "en-IN" },
  { label: "What medicines today?", lang: "en-IN" },
  { label: "मैंने बीपी की दवाई ले ली", lang: "hi-IN" },
];

function speakText(text, lang) {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || !text) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang || "en-IN";
    utter.rate = 0.94;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore restricted speech synthesis errors
  }
}

export default function VoiceAssistantSheet({
  open,
  onClose,
  onSendAssistantChat,
  onNavigate,
  onOpenEmergency,
}) {
  const [language, setLanguage] = useState("en-IN");
  const [phase, setPhase] = useState("idle"); // "idle" | "listening" | "thinking" | "result" | "error"
  const [transcript, setTranscript] = useState("");
  const [reply, setReply] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [typedText, setTypedText] = useState("");

  const recognitionRef = useRef(null);
  const submitRef = useRef(null);
  const SpeechRecognition =
    typeof window !== "undefined"
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore already stopped
    }
    recognitionRef.current = null;
  }, []);

  const submitCommand = useCallback(
    async (rawText, overrideLang) => {
      const cleaned = (rawText || "").trim();
      if (!cleaned) return;
      const activeLang = overrideLang || language;

      stopListening();
      setTranscript(cleaned);
      setPhase("thinking");
      setErrorMsg("");
      setReply(null);

      try {
        const res = await onSendAssistantChat({
          message: cleaned,
          patient_id: "older_adult",
          language: activeLang,
          history: [],
        });
        setReply(res);
        setPhase("result");
        if (res?.reply) {
          speakText(res.reply, res.language_used || activeLang);
        }
      } catch (err) {
        setErrorMsg(err?.message || "Could not reach Care Circle Voice AI.");
        setPhase("error");
      }
    },
    [language, onSendAssistantChat, stopListening]
  );

  useEffect(() => {
    submitRef.current = submitCommand;
  }, [submitCommand]);

  const startListening = useCallback(
    (langOverride) => {
      if (!SpeechRecognition) {
        setPhase("idle");
        setErrorMsg("Live mic isn't supported in this browser. Tap a quick command or type below.");
        return;
      }

      stopListening();
      setErrorMsg("");
      setReply(null);
      setTranscript("");

      const recognition = new SpeechRecognition();
      recognition.lang = langOverride || language;
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      let latestFinal = "";

      recognition.onstart = () => setPhase("listening");

      recognition.onresult = (event) => {
        let interim = "";
        let finalText = "";
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const piece = event.results[i][0]?.transcript || "";
          if (event.results[i].isFinal) {
            finalText += piece;
          } else {
            interim += piece;
          }
        }
        const combined = (finalText || interim).trim();
        if (combined) setTranscript(combined);
        if (finalText.trim()) {
          latestFinal = finalText.trim();
        }
      };

      recognition.onerror = (event) => {
        if (event?.error === "no-speech") {
          setErrorMsg("Didn't catch that. Tap the mic to try again.");
        } else if (event?.error === "not-allowed") {
          setErrorMsg("Microphone permission is blocked. Allow mic access or type below.");
        } else {
          setErrorMsg("Could not hear clearly. Tap the mic to try again.");
        }
        setPhase("error");
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        if (latestFinal) {
          submitRef.current?.(latestFinal, langOverride || language);
        } else {
          setPhase((prev) => (prev === "listening" ? "idle" : prev));
        }
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch {
        setErrorMsg("Microphone could not start. Tap the mic or type below.");
        setPhase("error");
      }
    },
    [SpeechRecognition, language, stopListening]
  );

  // Auto-start listening immediately when sheet opens (like Google Voice!)
  useEffect(() => {
    if (!open) {
      stopListening();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      return undefined;
    }

    const timer = setTimeout(() => {
      startListening(language);
    }, 60);

    function onKeyDown(e) {
      if (e.key === "Escape") onClose?.();
    }
    window.addEventListener("keydown", onKeyDown);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
      stopListening();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className="cc-voice-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Care Circle Voice Assistant"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="cc-voice-sheet">
        <div className="cc-voice-grabber" aria-hidden="true" />

        {/* Sheet Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <div style={{ display: "flex", gap: 6 }}>
            <button
              type="button"
              className={`cc-pill ${language === "en-IN" ? "active" : ""}`}
              style={{ minHeight: 34, padding: "4px 12px", fontSize: "0.82rem" }}
              onClick={() => {
                setLanguage("en-IN");
                startListening("en-IN");
              }}
            >
              EN
            </button>
            <button
              type="button"
              className={`cc-pill ${language === "hi-IN" ? "active" : ""}`}
              style={{ minHeight: 34, padding: "4px 12px", fontSize: "0.82rem" }}
              onClick={() => {
                setLanguage("hi-IN");
                startListening("hi-IN");
              }}
            >
              हिन्दी
            </button>
          </div>

          <button
            type="button"
            className="cc-icon-btn"
            aria-label="Close voice assistant"
            onClick={onClose}
          >
            <IconX size={20} />
          </button>
        </div>

        {/* Center Google-Voice Style Pulsing Mic Orb */}
        <div style={{ textAlign: "center", padding: "12px 0 8px" }}>
          <div className={`cc-voice-orb-wrap ${phase === "listening" ? "listening" : ""}`}>
            <button
              type="button"
              className={`cc-voice-orb ${phase === "listening" ? "listening" : ""}`}
              aria-label={phase === "listening" ? "Stop listening" : "Start listening"}
              onClick={() => {
                if (phase === "listening") {
                  stopListening();
                  if (transcript.trim()) submitCommand(transcript);
                } else {
                  startListening();
                }
              }}
            >
              <IconMic size={34} />
            </button>
          </div>

          <p
            style={{
              margin: "12px 0 2px",
              fontWeight: 700,
              fontSize: "1.12rem",
              color: "var(--ink-primary)",
            }}
          >
            {phase === "listening"
              ? language === "hi-IN"
                ? "सुन रही हूँ..."
                : "Listening..."
              : phase === "thinking"
                ? language === "hi-IN"
                  ? "समझ रही हूँ..."
                  : "Thinking..."
                : phase === "result"
                  ? "Done"
                  : language === "hi-IN"
                    ? "बोलने के लिए टैप करें"
                    : "Tap the mic to speak"}
          </p>

          {transcript && (
            <p style={{ margin: "6px auto 0", maxWidth: 360, fontSize: "0.98rem", color: "var(--green-primary)", fontWeight: 600 }}>
              “{transcript}”
            </p>
          )}
        </div>

        {/* Gemini Reply & Executed Action Badges */}
        {phase === "result" && reply && (
          <div className="cc-card-soft" style={{ padding: 14 }}>
            <p style={{ margin: 0, fontSize: "0.96rem", color: "var(--ink-primary)", lineHeight: 1.5 }}>
              {reply.reply}
            </p>

            {Array.isArray(reply.actions_taken) && reply.actions_taken.length > 0 && (
              <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
                {reply.actions_taken.map((act, idx) => (
                  <div
                    key={idx}
                    className={`cc-notice ${act.action_type === "emergency_sos" ? "cc-notice-danger" : "cc-notice-ok"}`}
                    style={{ padding: "8px 12px", fontSize: "0.84rem" }}
                  >
                    {act.action_type === "emergency_sos" ? <IconAlert size={15} /> : <IconCheck size={15} />}
                    <span>
                      <strong>{act.label}:</strong> {act.summary}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10, alignItems: "center" }}>
              <button
                type="button"
                className="cc-btn cc-btn-outline cc-btn-sm cc-btn-pill"
                onClick={() => speakText(reply.reply, reply.language_used || language)}
              >
                <IconVolume size={14} />
                <span>Replay</span>
              </button>
              {reply.source === "gemini" && (
                <span className="cc-badge cc-badge-ok">
                  <IconSparkles size={12} />
                  <span>Gemini AI</span>
                </span>
              )}
              {reply.suggested_tab && (
                <button
                  type="button"
                  className="cc-btn cc-btn-secondary cc-btn-sm cc-btn-pill"
                  onClick={() => {
                    onNavigate?.(reply.suggested_tab);
                    onClose?.();
                  }}
                >
                  Open {reply.suggested_tab}
                </button>
              )}
              {reply.escalated && (
                <button
                  type="button"
                  className="cc-btn cc-btn-emergency cc-btn-sm cc-btn-pill"
                  onClick={() => {
                    onOpenEmergency?.();
                    onClose?.();
                  }}
                >
                  <IconAlert size={14} />
                  <span>SOS Screen</span>
                </button>
              )}
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="cc-notice cc-notice-warn" role="alert" style={{ fontSize: "0.88rem" }}>
            <IconAlert size={16} />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Quick Tap Commands */}
        <div className="cc-pills" style={{ justifyContent: "center" }}>
          {QUICK_CHIPS.map((c) => (
            <button
              key={c.label}
              type="button"
              className="cc-pill"
              style={{ minHeight: 36, fontSize: "0.82rem" }}
              onClick={() => {
                setLanguage(c.lang);
                submitCommand(c.label, c.lang);
              }}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* Optional Type-Instead Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!typedText.trim()) return;
            const text = typedText.trim();
            setTypedText("");
            submitCommand(text);
          }}
          style={{ display: "flex", gap: 8 }}
        >
          <input
            className="cc-input"
            style={{ flex: 1, minHeight: 44 }}
            placeholder={language === "hi-IN" ? "या यहाँ लिखें..." : "Or type a command..."}
            value={typedText}
            onChange={(e) => setTypedText(e.target.value)}
          />
          <button
            type="submit"
            className="cc-btn cc-btn-primary cc-btn-sm"
            style={{ minHeight: 44 }}
            disabled={!typedText.trim() || phase === "thinking"}
            aria-label="Send command"
          >
            <IconSend size={16} />
          </button>
        </form>
      </div>
    </div>,
    document.body
  );
}
