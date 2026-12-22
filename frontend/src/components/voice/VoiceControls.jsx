import { useRef, useState } from "react";
import { IconMic, IconVolume } from "../ui/Icons";

/* Real Web Speech API helpers (STT + TTS) with honest fallback messaging */

export function VoiceMicButton({
  onTranscript,
  disabled = false,
  label = "Speak request",
  lang = "en-IN",
}) {
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  const recognitionRef = useRef(null);

  const SpeechRecognition =
    typeof window !== "undefined"
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  function handleToggle() {
    if (!SpeechRecognition) {
      setVoiceError("Voice input is not supported in this browser. Please type your request.");
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    setVoiceError("");
    const recognition = new SpeechRecognition();
    recognition.lang = lang;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => {
      setListening(false);
      setVoiceError("Could not capture audio. Please check microphone permission or type instead.");
    };
    recognition.onresult = (event) => {
      const spoken = event?.results?.[0]?.[0]?.transcript || "";
      if (spoken.trim()) {
        onTranscript(spoken.trim());
      }
    };

    recognitionRef.current = recognition;
    recognition.start();
  }

  return (
    <div className="voice-wrap">
      <button
        type="button"
        className={`btn btn-secondary btn-compact ${listening ? "is-listening" : ""}`}
        onClick={handleToggle}
        disabled={disabled}
      >
        <IconMic size={17} />
        <span>{listening ? "Listening... Tap to stop" : label}</span>
      </button>
      {voiceError && <p className="field-note field-note-warn">{voiceError}</p>}
    </div>
  );
}

export function ReadAloudButton({ text, label = "Read aloud", lang = "en-IN" }) {
  const [speaking, setSpeaking] = useState(false);

  function handleSpeak() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }

    window.speechSynthesis.cancel();
    if (speaking) {
      setSpeaking(false);
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    utterance.rate = 0.94;
    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
  }

  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return null;
  }

  return (
    <button
      type="button"
      className="btn-ghost-sm"
      onClick={handleSpeak}
      aria-label={speaking ? "Stop reading" : label}
    >
      <IconVolume size={16} />
      <span>{speaking ? "Stop" : label}</span>
    </button>
  );
}
