import { useRef, useState } from "react";
import { IconAlert, IconMic, IconSend, IconShield, IconSparkles } from "./Icons";
import { ReadAloudButton } from "./VoiceControls";

const SAMPLE_PROMPTS = [
  { label: "What medicines do I need to take today?", lang: "en-IN" },
  { label: "Summarize my verified medical profile", lang: "en-IN" },
  { label: "आज मुझे कौन सी दवाई लेनी है?", lang: "hi-IN" },
  { label: "मेरी अगली डॉक्टर की appointment कब है?", lang: "hi-IN" },
];

export default function TalkToCareCircleView({
  onSendAssistantChat,
  onNavigate,
  onOpenEmergency,
}) {
  const [language, setLanguage] = useState("en-IN");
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
      };
      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setChatError(err?.message || "Could not reach Care Circle Assistant.");
    } finally {
      setSending(false);
    }
  }

  function handleMicToggle() {
    if (!SpeechRecognition) {
      setVoiceError("Voice input is not supported in this browser. Please type your message below.");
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
      setVoiceError("Could not hear clearly. Please try again or type your message.");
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
      {/* Companion Header */}
      <section className="cc-hero-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
          <div>
            <span className="cc-hero-meta" style={{ marginBottom: 10 }}>
              <IconSparkles size={14} />
              <span>Personal Caregiving Companion</span>
            </span>
            <h2 className="font-serif" style={{ margin: "0 0 6px", fontSize: "1.55rem" }}>
              How can I help you today?
            </h2>
            <p className="cc-hero-sub">
              Ask about your medicines, upcoming doctor visits, or request assistance in English or Hindi.
            </p>
          </div>

          <div className="cc-pills" role="group" aria-label="Language selection">
            <button
              type="button"
              className={`cc-pill ${language === "en-IN" ? "active" : ""}`}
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
              className={`cc-pill ${language === "hi-IN" ? "active" : ""}`}
              style={{
                background: language === "hi-IN" ? "#ffffff" : "rgba(255,255,255,0.14)",
                color: language === "hi-IN" ? "var(--green-dark)" : "#ffffff",
                borderColor: "transparent",
              }}
              onClick={() => setLanguage("hi-IN")}
            >
              हिन्दी (Hindi)
            </button>
          </div>
        </div>
      </section>

      {/* Safety Guardrail Note */}
      <div className="cc-notice cc-notice-info">
        <IconShield size={18} />
        <span style={{ fontSize: "0.88rem" }}>
          Answers are grounded in your verified Care Circle records. This assistant never diagnoses medical conditions or invents prescriptions.
        </span>
      </div>

      {/* Quick Prompts */}
      <section className="cc-card">
        <p style={{ margin: "0 0 10px", fontWeight: 700, fontSize: "0.9rem", color: "var(--ink-secondary)" }}>
          Suggested questions
        </p>
        <div className="cc-pills">
          {SAMPLE_PROMPTS.map((p) => (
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
      </section>

      {/* Conversation Stream */}
      <section className="cc-card cc-chat-wrap" aria-label="Care Assistant Conversation">
        <div className="cc-chat-stream">
          {messages.length === 0 ? (
            <div style={{ textAlign: "center", padding: "32px 12px", color: "var(--ink-muted)" }}>
              <p style={{ margin: 0, fontWeight: 600, color: "var(--ink-secondary)" }}>
                Start a conversation below
              </p>
              <p style={{ margin: "4px 0 0", fontSize: "0.9rem" }}>
                Tap a suggested question, use the microphone, or type your request.
              </p>
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={`cc-bubble ${msg.role === "user" ? "cc-bubble-user" : "cc-bubble-ai"}`}
              >
                <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{msg.content}</p>

                {msg.role === "assistant" && (
                  <div style={{ marginTop: 10, display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                    <ReadAloudButton
                      text={msg.content}
                      lang={msg.language_used || language}
                    />
                    {msg.suggested_tab && onNavigate && (
                      <button
                        type="button"
                        className="cc-btn cc-btn-secondary cc-btn-sm"
                        onClick={() => onNavigate(msg.suggested_tab)}
                      >
                        Open {msg.suggested_tab}
                      </button>
                    )}
                    {msg.escalated && onOpenEmergency && (
                      <button
                        type="button"
                        className="cc-btn cc-btn-emergency cc-btn-sm"
                        onClick={onOpenEmergency}
                      >
                        <IconAlert size={15} />
                        <span>Open Emergency SOS</span>
                      </button>
                    )}
                  </div>
                )}

                {msg.escalated && msg.escalation_message && (
                  <div className="cc-notice cc-notice-danger" style={{ marginTop: 10 }}>
                    <IconAlert size={16} />
                    <span style={{ fontSize: "0.86rem" }}>{msg.escalation_message}</span>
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
          <button
            type="button"
            className={`cc-btn ${listening ? "cc-btn-emergency" : "cc-btn-secondary"}`}
            onClick={handleMicToggle}
            aria-label={listening ? "Stop listening" : "Speak your question"}
          >
            <IconMic size={18} />
            <span>{listening ? "Listening..." : "Speak"}</span>
          </button>
          <input
            className="cc-input"
            style={{ flex: 1, minWidth: 180 }}
            placeholder={language === "hi-IN" ? "अपना सवाल यहाँ लिखें..." : "Ask about medicines, appointments, or help..."}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
          />
          <button
            type="submit"
            className="cc-btn cc-btn-primary"
            disabled={sending || !inputText.trim()}
          >
            <IconSend size={17} />
            <span>{sending ? "Thinking..." : "Send"}</span>
          </button>
        </form>
      </section>
    </div>
  );
}
