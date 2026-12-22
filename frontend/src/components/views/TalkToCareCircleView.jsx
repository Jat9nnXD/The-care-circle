import { useRef, useState } from "react";
import { IconAlert, IconCheck, IconMic, IconSend, IconShield, IconSparkles, IconVolume } from "../ui/Icons";
import { ReadAloudButton } from "../voice/VoiceControls";

const QUICK_COMMANDS = [
  { label: "I took my BP tablet", lang: "en-IN" },
  { label: "I am feeling fine today", lang: "en-IN" },
  { label: "What medicines do I have today?", lang: "en-IN" },
  { label: "मैंने अपनी बीपी की दवाई ले ली", lang: "hi-IN" },
  { label: "मैं आज ठीक हूँ", lang: "hi-IN" },
  { label: "मेरी अगली डॉक्टर की appointment कब है?", lang: "hi-IN" },
];

function speakReply(text, lang) {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || !text) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang || "en-IN";
    utter.rate = 0.94;
    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech synthesis errors on restricted browsers
  }
}

export default function TalkToCareCircleView({
  onSendAssistantChat,
  onNavigate,
  onOpenEmergency,
}) {
  const [language, setLanguage] = useState("en-IN");
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  const [inputText, setInputText] = useState("");
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState("");
  const [messages, setMessages] = useState([]);

  const recognitionRef = useRef(null);
  const SpeechRecognition =
    typeof window !== "undefined"
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  async function submitPrompt(rawText, overrideLang) {
    const cleaned = rawText.trim();
    if (!cleaned || sending) return;
    const activeLang = overrideLang || language;

    setChatError("");
    setSending(true);

    const userMsg = {
      id: `u-${Date.now()}`,
      role: "user",
      content: cleaned,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInputText("");

    try {
      const result = await onSendAssistantChat({
        message: cleaned,
        patient_id: "older_adult",
        language: activeLang,
        history: nextHistory.slice(-8).map((m) => ({
          role: m.role,
          content: m.content,
        })),
      });

      const assistantMsg = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: result.reply,
        language_used: result.language_used || activeLang,
        source: result.source,
        escalated: Boolean(result.escalated),
        escalation_message: result.escalation_message,
        suggested_tab: result.suggested_tab,
        safety_note: result.safety_note,
        actions_taken: Array.isArray(result.actions_taken) ? result.actions_taken : [],
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if (autoSpeak && result.reply) {
        speakReply(result.reply, result.language_used || activeLang);
      }
    } catch (err) {
      setChatError(err?.message || "Could not reach Care Circle Voice Assistant.");
    } finally {
      setSending(false);
    }
  }

  function handleMicToggle() {
    if (!SpeechRecognition) {
      setVoiceError("Voice input is not supported in this browser. Tap a quick command or type below.");
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    setVoiceError("");
    const recognition = new SpeechRecognition();
    recognition.lang = language;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => {
      setListening(false);
      setVoiceError("Could not hear clearly. Please tap the mic and try again.");
    };
    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (transcript.trim()) {
        setInputText(transcript.trim());
        submitPrompt(transcript.trim());
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  }

  return (
    <div className="cc-stack view-enter">
      {/* Voice-First Hero Orb */}
      <section className="cc-hero-card" style={{ textAlign: "center", padding: "26px 20px" }}>
        <div style={{ display: "flex", justifyContent: "center", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
          <button
            type="button"
            className="cc-pill"
            style={{
              background: language === "en-IN" ? "#ffffff" : "rgba(255,255,255,0.14)",
              color: language === "en-IN" ? "var(--green-dark)" : "#ffffff",
              borderColor: "transparent",
            }}
            onClick={() => setLanguage("en-IN")}
          >
            English
          </button>
          <button
            type="button"
            className="cc-pill"
            style={{
              background: language === "hi-IN" ? "#ffffff" : "rgba(255,255,255,0.14)",
              color: language === "hi-IN" ? "var(--green-dark)" : "#ffffff",
              borderColor: "transparent",
            }}
            onClick={() => setLanguage("hi-IN")}
          >
            हिन्दी
          </button>
          <button
            type="button"
            className="cc-pill"
            style={{
              background: autoSpeak ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.08)",
              color: "#ffffff",
              borderColor: "rgba(255,255,255,0.3)",
            }}
            onClick={() => setAutoSpeak((v) => !v)}
          >
            <IconVolume size={14} />
            <span>{autoSpeak ? "Auto-Speak On" : "Muted"}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleMicToggle}
          disabled={sending}
          aria-label={listening ? "Stop listening" : "Tap and speak to Care Circle"}
          style={{
            width: 112,
            height: 112,
            borderRadius: "50%",
            border: listening ? "6px solid rgba(255,145,142,0.45)" : "6px solid rgba(255,255,255,0.22)",
            background: listening ? "var(--emergency)" : "#ffffff",
            color: listening ? "#ffffff" : "var(--green-primary)",
            display: "inline-flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 4,
            boxShadow: "0 12px 28px rgba(0, 0, 0, 0.22)",
            marginBottom: 14,
            transition: "transform 160ms ease, background-color 160ms ease",
          }}
        >
          <IconMic size={36} />
          <span style={{ fontSize: "0.74rem", fontWeight: 700 }}>
            {listening ? "Listening" : sending ? "Working" : "Tap to Speak"}
          </span>
        </button>

        <h2 className="font-serif" style={{ margin: "0 0 6px", fontSize: "1.48rem" }}>
          {listening
            ? language === "hi-IN"
              ? "सुन रही हूँ... बोलिए"
              : "Listening... go ahead"
            : language === "hi-IN"
              ? "बस बोलिए, मैं संभाल लूँगी"
              : "Just speak — I'll handle it"}
        </h2>
        <p className="cc-hero-sub" style={{ maxWidth: 420, margin: "0 auto" }}>
          Log medicines, record daily check-ins, book appointments, request help, or trigger SOS with your voice.
        </p>
      </section>

      {/* Live Automation & Safety Note */}
      <div className="cc-notice cc-notice-info">
        <IconShield size={18} />
        <span style={{ fontSize: "0.86rem" }}>
          Powered by Gemini AI · Actions update your Care Circle dashboard automatically. Prescriptions and verified medical history remain managed by your family/caregiver.
        </span>
      </div>

      {/* Conversation Stream */}
      <section className="cc-card cc-chat-wrap" aria-label="Voice Assistant Conversation">
        <div className="cc-chat-stream">
          {messages.length === 0 ? (
            <div style={{ textAlign: "center", padding: "18px 8px" }}>
              <p style={{ margin: "0 0 10px", fontWeight: 700, fontSize: "0.9rem", color: "var(--ink-secondary)" }}>
                Try saying or tapping:
              </p>
              <div className="cc-pills" style={{ justifyContent: "center" }}>
                {QUICK_COMMANDS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    className="cc-pill"
                    disabled={sending}
                    onClick={() => {
                      setLanguage(p.lang);
                      submitPrompt(p.label, p.lang);
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`cc-bubble ${msg.role === "user" ? "cc-bubble-user" : "cc-bubble-ai"}`}
              >
                <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{msg.content}</p>

                {/* Executed Action Confirmation Badges */}
                {Array.isArray(msg.actions_taken) && msg.actions_taken.length > 0 && (
                  <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
                    {msg.actions_taken.map((act, idx) => (
                      <div
                        key={`${msg.id}-act-${idx}`}
                        className={`cc-notice ${act.action_type === "emergency_sos" ? "cc-notice-danger" : "cc-notice-ok"}`}
                        style={{ padding: "8px 12px", fontSize: "0.84rem" }}
                      >
                        {act.action_type === "emergency_sos" ? <IconAlert size={15} /> : <IconCheck size={15} />}
                        <div>
                          <strong>{act.label}:</strong> {act.summary}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {msg.role === "assistant" && (
                  <div style={{ marginTop: 10, display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                    <ReadAloudButton text={msg.content} lang={msg.language_used || language} />
                    {msg.source === "gemini" && (
                      <span className="cc-badge cc-badge-ok">
                        <IconSparkles size={12} />
                        <span>Gemini AI</span>
                      </span>
                    )}
                    {msg.suggested_tab && onNavigate && (
                      <button
                        type="button"
                        className="cc-btn cc-btn-secondary cc-btn-sm cc-btn-pill"
                        onClick={() => onNavigate(msg.suggested_tab)}
                      >
                        Open {msg.suggested_tab}
                      </button>
                    )}
                    {msg.escalated && onOpenEmergency && (
                      <button
                        type="button"
                        className="cc-btn cc-btn-emergency cc-btn-sm cc-btn-pill"
                        onClick={onOpenEmergency}
                      >
                        <IconAlert size={15} />
                        <span>Emergency SOS</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        {voiceError && (
          <div className="cc-notice cc-notice-warn" role="alert">
            <IconAlert size={16} />
            <span>{voiceError}</span>
          </div>
        )}
        {chatError && (
          <div className="cc-notice cc-notice-danger" role="alert">
            <IconAlert size={16} />
            <span>{chatError}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitPrompt(inputText);
          }}
          style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
        >
          <input
            className="cc-input"
            style={{ flex: 1, minWidth: 180 }}
            placeholder={
              language === "hi-IN"
                ? "यहाँ लिखें या ऊपर माइक दबाएं..."
                : "Type a command or tap the mic above..."
            }
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
          />
          <button
            type="submit"
            className="cc-btn cc-btn-primary"
            disabled={sending || !inputText.trim()}
          >
            <IconSend size={17} />
            <span>{sending ? "Doing..." : "Send"}</span>
          </button>
        </form>
      </section>
    </div>
  );
}
