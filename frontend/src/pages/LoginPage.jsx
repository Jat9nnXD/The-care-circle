import { useState } from "react";
import {
  IconAlert,
  IconCareCross,
  IconCheck,
  IconHeart,
  IconPeople,
  IconPhone,
  IconShield,
  IconUser,
} from "../components/Icons";
import { sendOtp, verifyOtp } from "../api";

const SEEDED_ACCOUNTS = [
  { label: "Asha (Senior Citizen)", phone: "9820111223", role: "Senior Citizen" },
  { label: "Rohan (Family)", phone: "9820144556", role: "Family Member" },
  { label: "Priya (Caregiver)", phone: "9820177889", role: "Caregiver" },
];

const ROLE_OPTIONS = [
  {
    id: "older_adult",
    title: "Senior Citizen",
    desc: "Large text, simple daily check-ins, medicines & 1-tap SOS.",
    icon: IconHeart,
  },
  {
    id: "family",
    title: "Family Member",
    desc: "Monitor daily routines, alerts, appointments & coordinate care.",
    icon: IconPeople,
  },
  {
    id: "caregiver",
    title: "Caregiver",
    desc: "Manage assigned tasks, medication logs & emergency alerts.",
    icon: IconUser,
  },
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
      setError(err?.message || "Could not send verification code. Please check your connection.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(event) {
    event.preventDefault();
    if (!otp.trim() || otp.trim().length < 4) {
      setError("Please enter the 6-digit verification code.");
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
      setError(err?.message || "Invalid or expired code. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cc-auth-shell">
      <div className="cc-auth-frame view-enter">
        {/* Forest Green Editorial Welcome Card */}
        <section className="cc-auth-hero" aria-label="Welcome to Care Circle">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 28 }}>
              <div className="cc-brand-badge">
                <IconCareCross size={20} />
              </div>
              <div>
                <p
                  className="font-serif"
                  style={{ margin: 0, fontSize: "1.25rem", fontWeight: 700, color: "#ffffff" }}
                >
                  Care Circle
                </p>
                <p style={{ margin: 0, fontSize: "0.82rem", color: "rgba(247,245,239,0.78)" }}>
                  Personal Healthcare &amp; Caregiving
                </p>
              </div>
            </div>

            <h1>
              Care that connects.
              <br />
              Support that empowers.
            </h1>
            <p style={{ margin: 0, color: "rgba(247,245,239,0.86)", fontSize: "1rem", maxWidth: 400 }}>
              A calm, trustworthy companion for senior citizens, their families, and dedicated caregivers.
            </p>
          </div>

          <div className="cc-auth-pillars">
            <div className="cc-auth-pillar">
              <div style={{ marginBottom: 6, color: "#e6efe7" }}>
                <IconHeart size={20} />
              </div>
              <p style={{ margin: 0, fontWeight: 700, fontSize: "0.9rem" }}>Support</p>
              <p style={{ margin: "2px 0 0", fontSize: "0.75rem", color: "rgba(247,245,239,0.78)" }}>
                Daily routines &amp; medicines
              </p>
            </div>
            <div className="cc-auth-pillar">
              <div style={{ marginBottom: 6, color: "#e6efe7" }}>
                <IconPeople size={20} />
              </div>
              <p style={{ margin: 0, fontWeight: 700, fontSize: "0.9rem" }}>Connect</p>
              <p style={{ margin: "2px 0 0", fontSize: "0.75rem", color: "rgba(247,245,239,0.78)" }}>
                Family &amp; caregivers
              </p>
            </div>
            <div className="cc-auth-pillar">
              <div style={{ marginBottom: 6, color: "#e6efe7" }}>
                <IconShield size={20} />
              </div>
              <p style={{ margin: 0, fontWeight: 700, fontSize: "0.9rem" }}>Protect</p>
              <p style={{ margin: "2px 0 0", fontSize: "0.75rem", color: "rgba(247,245,239,0.78)" }}>
                Verified alerts &amp; SOS
              </p>
            </div>
          </div>
        </section>

        {/* Authentication & Role Selection Card */}
        <section className="cc-auth-card" aria-label="Sign in or register">
          <div style={{ marginBottom: 18 }}>
            <h2 className="font-serif" style={{ margin: "0 0 4px", fontSize: "1.5rem" }}>
              {mode === "login" ? "Welcome back" : "Create your account"}
            </h2>
            <p style={{ margin: 0, color: "var(--ink-secondary)", fontSize: "0.92rem" }}>
              {mode === "login"
                ? "Sign in with your phone number and one-time verification code."
                : "Choose your role and verify your phone number to get started."}
            </p>
          </div>

          <div
            className="cc-pills"
            role="tablist"
            aria-label="Authentication mode"
            style={{ display: "grid", gridTemplateColumns: "1fr 1fr", marginBottom: 18 }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`cc-pill ${mode === "login" ? "active" : ""}`}
              style={{ justifyContent: "center" }}
              onClick={() => switchMode("login")}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              className={`cc-pill ${mode === "register" ? "active" : ""}`}
              style={{ justifyContent: "center" }}
              onClick={() => switchMode("register")}
            >
              Get Started
            </button>
          </div>

          {error && (
            <div className="cc-notice cc-notice-danger" role="alert" style={{ marginBottom: 16 }}>
              <IconAlert size={18} />
              <span>{error}</span>
            </div>
          )}

          {step === "phone" ? (
            <form onSubmit={handleSendOtp} className="cc-stack">
              {mode === "register" && (
                <>
                  <div className="cc-field">
                    <span className="cc-label">Select Your Role</span>
                    <div className="cc-role-grid" role="radiogroup" aria-label="Account role">
                      {ROLE_OPTIONS.map((opt) => {
                        const Icon = opt.icon;
                        const active = role === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            className={`cc-role-card ${active ? "active" : ""}`}
                            onClick={() => setRole(opt.id)}
                          >
                            <span className="cc-action-icon">
                              <Icon size={18} />
                            </span>
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <p style={{ margin: 0, fontWeight: 700, fontSize: "0.95rem" }}>
                                {opt.title}
                              </p>
                              <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--ink-secondary)" }}>
                                {opt.desc}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="cc-field">
                    <label className="cc-label" htmlFor="cc-reg-name">
                      Full Name
                    </label>
                    <input
                      id="cc-reg-name"
                      className="cc-input"
                      placeholder="e.g. Asha Deshmukh"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </div>

                  {role === "older_adult" && (
                    <div className="cc-grid-2">
                      <div className="cc-field">
                        <label className="cc-label" htmlFor="cc-reg-age">
                          Age (optional)
                        </label>
                        <input
                          id="cc-reg-age"
                          type="number"
                          min="40"
                          max="120"
                          className="cc-input"
                          placeholder="e.g. 72"
                          value={age}
                          onChange={(e) => setAge(e.target.value)}
                        />
                      </div>
                      <div className="cc-field">
                        <label className="cc-label" htmlFor="cc-reg-blood">
                          Blood Group (optional)
                        </label>
                        <input
                          id="cc-reg-blood"
                          className="cc-input"
                          placeholder="e.g. O+"
                          value={bloodGroup}
                          onChange={(e) => setBloodGroup(e.target.value)}
                        />
                      </div>
                    </div>
                  )}
                </>
              )}

              <div className="cc-field">
                <label className="cc-label" htmlFor="cc-auth-phone">
                  Phone Number
                </label>
                <input
                  id="cc-auth-phone"
                  type="tel"
                  className="cc-input"
                  placeholder="+91 98201 11223"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
              </div>

              <button type="submit" className="cc-btn cc-btn-primary" disabled={busy}>
                <IconPhone size={18} />
                <span>{busy ? "Sending code..." : "Send Verification Code"}</span>
              </button>

              {mode === "login" && (
                <div style={{ paddingTop: 10, borderTop: "1px solid var(--border)" }}>
                  <p style={{ margin: "0 0 8px", fontSize: "0.8rem", color: "var(--ink-muted)" }}>
                    Demo accounts (tap to fill phone number):
                  </p>
                  <div className="cc-pills">
                    {SEEDED_ACCOUNTS.map((acc) => (
                      <button
                        key={acc.phone}
                        type="button"
                        className="cc-pill"
                        onClick={() => {
                          setPhone(acc.phone);
                          setError("");
                        }}
                      >
                        {acc.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="cc-stack">
              {otpInfo?.dev_otp && (
                <div className="cc-notice cc-notice-info">
                  <IconCheck size={18} />
                  <div>
                    <p style={{ margin: 0, fontWeight: 700 }}>
                      Development Verification Code: {otpInfo.dev_otp}
                    </p>
                    <p style={{ margin: "2px 0 0", fontSize: "0.82rem" }}>
                      Sent for {otpInfo.phone} (no SMS gateway configured in local mode).
                    </p>
                  </div>
                </div>
              )}

              <div className="cc-field">
                <label className="cc-label" htmlFor="cc-auth-otp">
                  6-Digit Verification Code
                </label>
                <input
                  id="cc-auth-otp"
                  type="text"
                  inputMode="numeric"
                  className="cc-input"
                  placeholder="Enter 6-digit code"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  autoFocus
                  required
                />
              </div>

              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="button"
                  className="cc-btn cc-btn-outline"
                  onClick={() => {
                    setStep("phone");
                    setOtp("");
                    setError("");
                  }}
                >
                  Change Number
                </button>
                <button type="submit" className="cc-btn cc-btn-primary" style={{ flex: 1 }} disabled={busy}>
                  {busy ? "Verifying..." : "Verify & Continue"}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
