import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { fetchAssistantSpeechBlob } from "../../services/api";
import {
  IconAlert,
  IconCheck,
  IconMic,
  IconSend,
  IconSparkles,
  IconVolume,
  IconX,
} from "../ui/Icons";

const QUICK_CHIPS = [
  { label: "I took my BP tablet", lang: "en-IN" },
  { label: "I am feeling fine", lang: "en-IN" },
  { label: "What medicines today?", lang: "en-IN" },
  { label: "मैंने बीपी की दवाई ले ली", lang: "hi-IN" },
];

let activeAudio = null;
let activeAudioUrl = null;

function stopSpeechAudio() {
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // Ignore
    }
    activeAudio = null;
  }
  if (activeAudioUrl) {
    try {
      URL.revokeObjectURL(activeAudioUrl);
    } catch {
      // Ignore
    }
    activeAudioUrl = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}

async function speakText(text, lang) {
  if (!text) return;
  stopSpeechAudio();
  // 1. Primary: Real server-side MP3 voice (works reliably in Android APK WebViews!)
  try {
    const blob = await fetchAssistantSpeechBlob(text, lang || "en-IN");
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    activeAudio = audio;
    activeAudioUrl = url;
    audio.onended = () => {
      if (activeAudioUrl === url) {
        URL.revokeObjectURL(url);
        activeAudioUrl = null;
        activeAudio = null;
      }
    };
    await audio.play();
    return;
  } catch {
    // Fallback to browser SpeechSynthesis below
  }
  // 2. Fallback: Browser SpeechSynthesis
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang || "en-IN";
      utter.rate = 0.94;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore
    }
  }
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || "");
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error("Could not read recorded audio."));
    reader.readAsDataURL(blob);
  });
}

export default function VoiceAssistantSheet({
  open,
  onClose,
  onSendAssistantChat,
  onSendAssistantVoice,
  onNavigate,
  onOpenEmergency,
}) {
  const [language, setLanguage] = useState("en-IN");
  const [phase, setPhase] = useState("idle"); // "idle" | "listening" | "recording" | "thinking" | "result" | "error"
  const [transcript, setTranscript] = useState("");
  const [reply, setReply] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [typedText, setTypedText] = useState("");

  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordTimerRef = useRef(null);
  const submitRef = useRef(null);
  const preferRecorderRef = useRef(false);

  const SpeechRecognition =
    typeof window !== "undefined"
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  const stopStreamTracks = useCallback(() => {
    if (recordTimerRef.current) {
      clearTimeout(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    try {
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    } catch {
      // Ignore
    }
    mediaStreamRef.current = null;
  }, []);

  const stopAllCapture = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore
    }
    recognitionRef.current = null;
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
    } catch {
      // Ignore
    }
    stopStreamTracks();
  }, [stopStreamTracks]);

  const submitCommand = useCallback(
    async (rawText, overrideLang) => {
      const cleaned = (rawText || "").trim();
      if (!cleaned) return;
      const activeLang = overrideLang || language;

      stopAllCapture();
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
    [language, onSendAssistantChat, stopAllCapture]
  );

  useEffect(() => {
    submitRef.current = submitCommand;
  }, [submitCommand]);

  const startMediaRecorderFallback = useCallback(
    async (langOverride) => {
      const activeLang = langOverride || language;
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia ||
        typeof MediaRecorder === "undefined" ||
        !onSendAssistantVoice
      ) {
        setErrorMsg("Microphone isn't available here. Tap a quick command or type below.");
        setPhase("error");
        return;
      }

      try {
        setErrorMsg("");
        setReply(null);
        setTranscript("");
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        const mimeType = MediaRecorder.isTypeSupported("audio/webm")
          ? "audio/webm"
          : MediaRecorder.isTypeSupported("audio/mp4")
            ? "audio/mp4"
            : "";
        const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
        audioChunksRef.current = [];
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            audioChunksRef.current.push(ev.data);
          }
        };

        recorder.onstop = async () => {
          const chunks = audioChunksRef.current;
          audioChunksRef.current = [];
          mediaRecorderRef.current = null;
          stopStreamTracks();
          if (!chunks.length) {
            setPhase("idle");
            return;
          }
          const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
          if (blob.size < 400) {
            setErrorMsg("Recording was too short. Tap the mic and speak clearly.");
            setPhase("error");
            return;
          }
          setPhase("thinking");
          try {
            const audioBase64 = await blobToBase64(blob);
            const res = await onSendAssistantVoice({
              audio_base64: audioBase64,
              mime_type: blob.type || "audio/webm",
              language: activeLang,
            });
            if (res?.transcript) setTranscript(res.transcript);
            setReply(res);
            setPhase("result");
            if (res?.reply) speakText(res.reply, res.language_used || activeLang);
          } catch (err) {
            setErrorMsg(err?.message || "Could not process voice recording. Please try again.");
            setPhase("error");
          }
        };

        recorder.start();
        setPhase("recording");
        // Auto-stop after 7 seconds so seniors don't have to remember to stop
        recordTimerRef.current = setTimeout(() => {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
            mediaRecorderRef.current.stop();
          }
        }, 7000);
      } catch (err) {
        stopStreamTracks();
        if (err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError") {
          setErrorMsg("Microphone permission is blocked. Allow mic access in your browser or type below.");
        } else {
          setErrorMsg("No microphone detected. Tap a quick command or type below.");
        }
        setPhase("error");
      }
    },
    [language, onSendAssistantVoice, stopStreamTracks]
  );

  const startListening = useCallback(
    (langOverride) => {
      const activeLang = langOverride || language;
      stopAllCapture();
      setErrorMsg("");
      setReply(null);
      setTranscript("");

      // If Web Speech failed earlier (e.g. embedded webview / Firefox), go straight to Gemini MediaRecorder!
      if (!SpeechRecognition || preferRecorderRef.current) {
        startMediaRecorderFallback(activeLang);
        return;
      }

      const recognition = new SpeechRecognition();
      recognition.lang = activeLang;
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      let latestFinal = "";
      let switchedToFallback = false;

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
        if (finalText.trim()) latestFinal = finalText.trim();
      };

      recognition.onerror = (event) => {
        const code = event?.error || "";
        // Automatically switch to Gemini native audio recording when browser Speech API isn't supported!
        if (code === "network" || code === "service-not-allowed" || code === "language-not-supported") {
          switchedToFallback = true;
          preferRecorderRef.current = true;
          recognitionRef.current = null;
          startMediaRecorderFallback(activeLang);
          return;
        }
        if (code === "no-speech") {
          setErrorMsg("Didn't hear anything. Tap the mic and speak clearly.");
        } else if (code === "not-allowed") {
          setErrorMsg("Microphone permission is blocked. Allow mic access or type below.");
        } else if (code === "audio-capture") {
          setErrorMsg("No microphone found. Tap a quick command or type below.");
        } else {
          setErrorMsg(`Voice error (${code || "unknown"}). Tap the mic to try again or type below.`);
        }
        setPhase("error");
      };

      recognition.onend = () => {
        if (switchedToFallback) return;
        recognitionRef.current = null;
        if (latestFinal) {
          submitRef.current?.(latestFinal, activeLang);
        } else {
          setPhase((prev) => (prev === "listening" ? "idle" : prev));
        }
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch {
        preferRecorderRef.current = true;
        startMediaRecorderFallback(activeLang);
      }
    },
    [SpeechRecognition, language, startMediaRecorderFallback, stopAllCapture]
  );

  // Auto-start listening immediately when sheet opens (like Google Voice!)
  useEffect(() => {
    if (!open) {
      stopAllCapture();
      stopSpeechAudio();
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
      stopAllCapture();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const isActiveMic = phase === "listening" || phase === "recording";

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
          <div className={`cc-voice-orb-wrap ${isActiveMic ? "listening" : ""}`}>
            <button
              type="button"
              className={`cc-voice-orb ${isActiveMic ? "listening" : ""}`}
              aria-label={isActiveMic ? "Stop and send" : "Start listening"}
              onClick={() => {
                if (phase === "recording" && mediaRecorderRef.current) {
                  mediaRecorderRef.current.stop();
                } else if (phase === "listening") {
                  recognitionRef.current?.stop();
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
            {phase === "recording"
              ? language === "hi-IN"
                ? "रिकॉर्ड हो रहा है... बोल कर टैप करें"
                : "Recording... tap mic when done"
              : phase === "listening"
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
