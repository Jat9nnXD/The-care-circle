import { useState } from "react";
import { IconAlert, IconCareCross, IconCheck, IconPhone, IconShield } from "../components/Icons";
import { sendOtp, verifyOtp } from "../api";

const SEEDED_NUMBERS = [
  { label: "Asha (Older Adult)", phone: "9820111223" },
  { label: "Rohan (Family)", phone: "9820144556" },
  { label: "Priya (Caregiver)", phone: "9820177889" },
];

export default function LoginPage({ onLogin }) {
  const [mode, setMode] = useState("login"); // "login" | "register"
  const [step, setStep] = useState("phone"); // "phone" | "otp"

  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState("older_adult");
  const [age, setAge] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");
  const [otp, setOtp] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [otpInfo, setOtpInfo] = useState(null);

  function switchMode(nextMode) {
    setMode(nextMode);
    setStep("phone");
    setOtp("");
    setOtpInfo(null);
    setError("");
  }

  async function handleSendOtp(event) {
    event.preventDefault();
    const cleaned = phone.trim();
    if (!cleaned || cleaned.replace(/\D/g, "").length < 7) {
      setError("Please enter a valid phone number.");
      return;
    }
    if (mode === "register" && name.trim().length < 2) {
      setError("Please enter your full name to register.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const res = await sendOtp({ phone: cleaned, mode });
      setOtpInfo(res);
      setStep("otp");
    } catch (err) {
      setError(err?.message || "Could not send OTP. Please check your connection.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(event) {
    event.preventDefault();
    if (!otp.trim() || otp.trim().length < 4) {
      setError("Please enter the 6-digit OTP code.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const payload = {
        phone: otpInfo?.phone || phone.trim(),
        otp: otp.trim(),
        mode,
      };
      if (mode === "register") {
        payload.name = name.trim();
        payload.role = role;
        if (role === "older_adult") {
          if (age) payload.age = Number(age);
          if (bloodGroup.trim()) payload.blood_group = bloodGroup.trim();
        }
      }
      const session = await verifyOtp(payload);
      onLogin(session);
    } catch (err) {
      setError(err?.message || "Invalid or expired OTP. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-shell">
      <div className="login-frame view-enter">
        <section className="login-intro">
          <div>
            <div className="login-brand" style={{ marginBottom: 32 }}>
              <div className="brand-mark">
                <IconCareCross size={20} />
              </div>
              <div>
                <p style={{ margin: 0, fontWeight: 650, fontSize: "1.02rem", letterSpacing: "-0.015em", color: "var(--ink-900)" }}>
                  The Care Circle
                </p>
                <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--ink-500)" }}>
                  Personal Healthcare &amp; Caregiving Assistant
                </p>
              </div>
            </div>

            <h1 className="login-title">Calm, reliable care for everyone in the circle.</h1>
            <p className="login-desc">
              Sign in or register using just your phone number and a one-time verification code. Your medical records, medications, and appointments stay synced in Supabase.
            </p>
          </div>

          <ul className="login-points">
            <li>
              <span style={{ color: "var(--brand)", flexShrink: 0, marginTop: 2 }}>
                <IconCheck size={16} />
              </span>
              <span>Simple Phone Number &amp; OTP login — no passwords to remember</span>
            </li>
            <li>
              <span style={{ color: "var(--brand)", flexShrink: 0, marginTop: 2 }}>
                <IconCheck size={16} />
              </span>
              <span>Daily medication schedule, missed-dose alerts &amp; doctor appointments</span>
            </li>
            <li>
              <span style={{ color: "var(--brand)", flexShrink: 0, marginTop: 2 }}>
                <IconCheck size={16} />
              </span>
              <span>Hindi &amp; English voice AI care assistant grounded in your records</span>
            </li>
          </ul>
        </section>

        <section className="login-picker">
          <div className="filter-pills" role="tablist" aria-label="Authentication mode" style={{ width: "100%", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`filter-pill ${mode === "login" ? "active" : ""}`}
              style={{ flex: 1, justifyContent: "center", minHeight: 44 }}
              onClick={() => switchMode("login")}
            >
              Log In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className={`filter-pill ${mode === "register" ? "active" : ""}`}
              style={{ flex: 1, justifyContent: "center", minHeight: 44 }}
              onClick={() => switchMode("register")}
            >
              Register
            </button>
          </div>

          <div>
            <h2 className="page-heading">
              {mode === "login" ? "Sign in with Phone" : "Create your Care Circle account"}
            </h2>
            <p className="page-lead">
              {step === "phone"
                ? mode === "login"
                  ? "Enter your registered phone number to receive a 6-digit OTP."
                  : "Register your phone number and basic details to store your care records."
                : `Enter the 6-digit verification code for ${otpInfo?.phone || phone}.`}
            </p>
          </div>

          {error && (
            <div className="notice notice-danger" role="alert">
              <IconAlert size={16} />
              <span>{error}</span>
            </div>
          )}

          {step === "phone" ? (
            <form className="stack-sm" onSubmit={handleSendOtp}>
              {mode === "register" && (
                <>
                  <label className="field">
                    <span className="field-label">Full Name</span>
                    <input
                      type="text"
                      className="input"
                      style={{ minHeight: 48, fontSize: "1rem" }}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g., Sunita Joshi"
                      required
                    />
                  </label>

                  <label className="field">
                    <span className="field-label">Your Role</span>
                    <select
                      className="select"
                      style={{ minHeight: 48, fontSize: "1rem" }}
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                    >
                      <option value="older_adult">Older Adult (Senior Citizen)</option>
                      <option value="family">Family Member</option>
                      <option value="caregiver">Caregiver</option>
                    </select>
                  </label>

                  {role === "older_adult" && (
                    <div className="form-grid-2">
                      <label className="field">
                        <span className="field-label">Age</span>
                        <input
                          type="number"
                          min="1"
                          max="129"
                          className="input"
                          value={age}
                          onChange={(e) => setAge(e.target.value)}
                          placeholder="e.g., 70"
                        />
                      </label>
                      <label className="field">
                        <span className="field-label">Blood Group</span>
                        <input
                          type="text"
                          className="input"
                          value={bloodGroup}
                          onChange={(e) => setBloodGroup(e.target.value)}
                          placeholder="e.g., B+"
                        />
                      </label>
                    </div>
                  )}
                </>
              )}

              <label className="field">
                <span className="field-label">Phone Number</span>
                <div style={{ position: "relative", display: "flex", alignItems: "center", width: "100%" }}>
                  <span style={{ position: "absolute", left: 14, color: "var(--ink-500)", display: "inline-flex", pointerEvents: "none" }}>
                    <IconPhone size={18} />
                  </span>
                  <input
                    type="tel"
                    className="input"
                    style={{ minHeight: 50, fontSize: "1.05rem", paddingLeft: 42 }}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98201 11223"
                    autoComplete="tel"
                    required
                  />
                </div>
              </label>

              <button
                type="submit"
                className="btn btn-primary"
                style={{ minHeight: 50, fontSize: "1.02rem" }}
                disabled={busy}
              >
                {busy ? "Sending OTP..." : "Send OTP"}
              </button>

              {mode === "login" && (
                <div className="stack-sm" style={{ paddingTop: 6 }}>
                  <p className="field-note">Quick-fill seeded Supabase numbers:</p>
                  <div className="filter-pills">
                    {SEEDED_NUMBERS.map((item) => (
                      <button
                        key={item.phone}
                        type="button"
                        className="filter-pill"
                        onClick={() => setPhone(item.phone)}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </form>
          ) : (
            <form className="stack-sm" onSubmit={handleVerifyOtp}>
              {otpInfo?.delivery_mode === "dev_preview" && otpInfo?.dev_otp && (
                <div className="notice notice-warn" role="status">
                  <IconShield size={16} />
                  <span>
                    <strong>Dev Preview (No SMS gateway configured):</strong> Your OTP is{" "}
                    <strong className="tabular">{otpInfo.dev_otp}</strong>
                  </span>
                </div>
              )}

              <label className="field">
                <span className="field-label">6-Digit OTP Code</span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  className="input tabular"
                  style={{ minHeight: 52, fontSize: "1.3rem", letterSpacing: "0.2em", textAlign: "center" }}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  placeholder="••••••"
                  autoFocus
                  required
                />
              </label>

              <button
                type="submit"
                className="btn btn-primary"
                style={{ minHeight: 50, fontSize: "1.02rem" }}
                disabled={busy}
              >
                {busy
                  ? "Verifying..."
                  : mode === "register"
                    ? "Verify & Create Account"
                    : "Verify & Log In"}
              </button>

              <div className="row-between">
                <button
                  type="button"
                  className="btn-ghost-sm"
                  disabled={busy}
                  onClick={() => {
                    setStep("phone");
                    setOtp("");
                    setError("");
                  }}
                >
                  Change Phone Number
                </button>
                <button
                  type="button"
                  className="btn-ghost-sm"
                  disabled={busy}
                  onClick={handleSendOtp}
                >
                  Resend OTP
                </button>
              </div>
            </form>
          )}

          <div className="permission-box">
            <span style={{ color: "var(--brand)", flexShrink: 0, marginTop: 2 }}>
              <IconShield size={16} />
            </span>
            <span>
              Your phone number and care details are stored in Supabase Postgres. Real SMS delivery requires configuring an SMS provider.
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
