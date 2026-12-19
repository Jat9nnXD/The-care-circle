import { useRef, useState } from "react";
import { IconAlert, IconMic, IconSend, IconShield } from "./Icons";
import { ReadAloudButton } from "./VoiceControls";

const SAMPLE_PROMPTS = [
  { label: "आज मुझे कौन सी दवाई लेनी है?", lang: "hi-IN" },
  { label: "मेरी अगली डॉक्टर की appointment कब है?", lang: "hi-IN" },
  { label: "मुझे बहुत ज्यादा चक्कर आ रहे हैं।", lang: "hi-IN" },
  { label: "What are my allergies and primary doctor?", lang: "en-IN" },
];

export default function TalkToCareCircleView({
  onSendAssistantChat,
  onNavigate,
}) {
  const [language, setLanguage] = useState("hi-IN");
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  const [transcribedText, setTranscribedText] = useState("");
  const [inputText, setInputText] = useState("");
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState("");
  const [messages, setMessages] = useState([]);

  const recognitionRef = useRef(null);
  const SpeechRecognition =
    typeof window !== "undefined"
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  async function submitPrompt(rawText) {
    const cleaned = rawText.trim();
    if (!cleaned || sending) return;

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
        language,
        history: nextHistory.slice(-8).map((m) => ({
          role: m.role,
          content: m.content,
        })),
      });

      const assistantMsg = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: result.reply,
        language_used: result.language_used || language,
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
      setVoiceError(
        "Voice recognition is not supported in this browser. Please type your question below."
      );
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
      setVoiceError(
        "Could not capture voice audio. Check microphone permission or type your question below."
      );
    };
    recognition.onresult = (event) => {
      const spoken = (event?.results?.[0]?.[0]?.transcript || "").trim();
      if (spoken) {
        setTranscribedText(spoken);
        submitPrompt(spoken);
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  }

  const latestAssistant = [...messages].reverse().find((m) => m.role === "assistant");

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <p className="section-label">AI Care Assistant</p>
          <h1 className="page-heading">Talk to Care Circle</h1>
          <p className="page-lead">
            Ask in Hindi or English about your medicines, doctor appointments, or daily care.
          </p>
        </div>

        <div className="filter-pills" role="group" aria-label="Voice language">
          <button
            type="button"
            className={`filter-pill ${language === "hi-IN" ? "active" : ""}`}
            onClick={() => setLanguage("hi-IN")}
          >
            हिन्दी (hi-IN)
          </button>
          <button
            type="button"
            className={`filter-pill ${language === "en-IN" ? "active" : ""}`}
            onClick={() => setLanguage("en-IN")}
          >
            English (en-IN)
          </button>
        </div>
      </div>

      {/* Prominent Microphone Card (never auto-activates) */}
      <section
        className="panel stack"
        style={{
          alignItems: "center",
          textAlign: "center",
          padding: "28px 20px",
          borderColor: listening ? "var(--brand)" : "var(--border)",
        }}
      >
        <button
          type="button"
          className={`btn ${listening ? "btn-secondary is-listening" : "btn-primary"}`}
          onClick={handleMicToggle}
          disabled={sending}
          aria-pressed={listening}
          style={{
            minHeight: 72,
            minWidth: 260,
            borderRadius: 999,
            fontSize: "1.12rem",
            padding: "0 28px",
            boxShadow: "0 6px 18px rgba(51, 78, 98, 0.18)",
          }}
        >
          <IconMic size={24} />
          <span>
            {listening
              ? language === "hi-IN"
                ? "सुन रहा हूँ... रोकने के लिए दबाएं"
                : "Listening... Tap to stop"
              : language === "hi-IN"
                ? "बोलने के लिए माइक दबाएं"
                : "Tap Microphone to Speak"}
          </span>
        </button>

        <p className="field-note" role="status" style={{ fontSize: "0.95rem" }}>
          {sending
            ? "Getting your verified care information..."
            : listening
              ? `Listening in ${language === "hi-IN" ? "Hindi (hi-IN)" : "English (en-IN)"}...`
              : "Microphone is off. Tap the button above only when you are ready to speak."}
        </p>

        {transcribedText && (
          <div className="row-card" style={{ width: "100%", textAlign: "left" }}>
            <p className="section-label">Last Spoken Message</p>
            <p className="row-title" style={{ marginTop: 4 }}>{transcribedText}</p>
          </div>
        )}

        {voiceError && (
          <div className="notice notice-warn" role="alert" style={{ width: "100%", textAlign: "left" }}>
            <IconAlert size={16} />
            <span>{voiceError}</span>
          </div>
        )}
      </section>

      {/* Quick Sample Prompts */}
      <section className="stack-sm">
        <p className="section-label">Try Asking</p>
        <div className="filter-pills">
          {SAMPLE_PROMPTS.map((item) => (
            <button
              key={item.label}
              type="button"
              className="filter-pill"
              disabled={sending}
              onClick={() => {
                setLanguage(item.lang);
                submitPrompt(item.label);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {/* Text Input Alternative */}
      <form
        className="panel stack-sm"
        onSubmit={(e) => {
          e.preventDefault();
          submitPrompt(inputText);
        }}
      >
        <label className="field">
          <span className="field-label">Or type your question (Hindi or English)</span>
          <div style={{ display: "flex", gap: 10 }}>
            <input
              type="text"
              className="input"
              style={{ minHeight: 48, fontSize: "1rem" }}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                language === "hi-IN"
                  ? "यहाँ लिखें, जैसे: आज मुझे कौन सी दवाई लेनी है?"
                  : "Type here, e.g. Which medicines do I take today?"
              }
            />
            <button
              type="submit"
              className="btn btn-primary btn-compact"
              disabled={sending || !inputText.trim()}
              style={{ minHeight: 48, padding: "0 20px" }}
            >
              <IconSend size={17} />
              <span>{sending ? "..." : "Send"}</span>
            </button>
          </div>
        </label>
      </form>

      {chatError && (
        <div className="notice notice-danger" role="alert">
          <IconAlert size={16} />
          <span>{chatError}</span>
        </div>
      )}

      {/* Session Conversation History */}
      {messages.length > 0 && (
        <section className="panel stack" aria-label="Conversation history">
          <div className="row-between">
            <h2 className="panel-title">Conversation</h2>
            {latestAssistant && (
              <ReadAloudButton
                text={latestAssistant.content}
                label={latestAssistant.language_used === "hi-IN" ? "सुनें (Read Aloud)" : "Read Aloud"}
                lang={latestAssistant.language_used || language}
              />
            )}
          </div>

          <div className="stack-sm">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className="row-card"
                style={{
                  background: msg.role === "user" ? "var(--tint)" : "var(--surface)",
                  borderColor: msg.escalated ? "var(--alert)" : "var(--border)",
                }}
              >
                <div className="row-between" style={{ marginBottom: 4 }}>
                  <span className="section-label">
                    {msg.role === "user" ? "You" : "Care Circle Assistant"}
                  </span>
                  {msg.role === "assistant" && (
                    <div className="row-actions">
                      <span className="badge badge-blue">
                        {msg.source === "fallback" ? "Record Lookup (Fallback)" : msg.source}
                      </span>
                      <ReadAloudButton
                        text={msg.content}
                        label="Listen"
                        lang={msg.language_used || language}
                      />
                    </div>
                  )}
                </div>

                <p style={{ whiteSpace: "pre-line", fontSize: "1.02rem", lineHeight: 1.55, margin: 0 }}>
                  {msg.content}
                </p>

                {msg.escalated && msg.escalation_message && (
                  <div className="notice notice-danger" style={{ marginTop: 10 }}>
                    <IconAlert size={16} />
                    <span>{msg.escalation_message}</span>
                  </div>
                )}

                {msg.suggested_tab && (
                  <div style={{ marginTop: 10 }}>
                    <button
                      type="button"
                      className="btn-outline-sm"
                      onClick={() => onNavigate(msg.suggested_tab)}
                    >
                      Open {msg.suggested_tab}
                    </button>
                  </div>
                )}

                {msg.safety_note && (
                  <p className="field-note" style={{ marginTop: 8 }}>
                    {msg.safety_note}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="permission-box">
        <IconShield size={16} />
        <span>
          Care Circle AI uses only your verified records and never diagnoses or changes prescriptions. For emergencies, call 112 / 108 immediately.
        </span>
      </div>
    </div>
  );
}
