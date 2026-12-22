import { useState } from "react";
import {
  IconAlert,
  IconCareCross,
  IconHeart,
  IconPeople,
  IconShield,
  IconUser,
} from "../components/ui/Icons";
import { loginUser, registerUser } from "../services/api";

const ROLE_OPTIONS = [
  {
    id: "older_adult",
    title: "Senior Citizen",
    desc: "Large text, voice commands, medicines & 1-tap SOS.",
    icon: IconHeart,
  },
  {
    id: "family",
    title: "Family Member",
    desc: "Monitor daily routines, alerts, appointments & connect with code.",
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

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [name, setName] = useState("");
  const [role, setRole] = useState("older_adult");
  const [phone, setPhone] = useState("");
  const [age, setAge] = useState("");
  const [bloodGroup, setBloodGroup] = useState("");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function switchMode(nextMode) {
    setMode(nextMode);
    setError("");
    setShowPassword(false);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const cleanUser = username.trim();
    if (cleanUser.length < 2) {
      setError("Please enter your User ID.");
      return;
    }
    if (password.length < 4) {
      setError("Please enter your password.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      if (mode === "login") {
        const session = await loginUser({ username: cleanUser, password });
        onLogin(session);
      } else {
        if (name.trim().length < 2) {
          setError("Please enter your full name.");
          setBusy(false);
          return;
        }
        if (password.length < 6) {
          setError("Password must be at least 6 characters.");
          setBusy(false);
          return;
        }
        const payload = {
          username: cleanUser,
          password,
          name: name.trim(),
          role,
          phone: phone.trim(),
        };
        if (role === "older_adult") {
          if (age) payload.age = Number(age);
          if (bloodGroup.trim()) payload.blood_group = bloodGroup.trim();
        }
        const session = await registerUser(payload);
        onLogin(session);
      }
    } catch (err) {
      setError(
        err?.message ||
          (mode === "login"
            ? "Invalid User ID or password."
            : "Could not create your account. Please try again.")
      );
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
                Live alerts &amp; SOS
              </p>
            </div>
          </div>
        </section>

        {/* Sign In / Register Card (User ID + Password — zero demo credentials displayed) */}
        <section className="cc-auth-card" aria-label="Sign in or register">
          <div style={{ marginBottom: 18 }}>
            <h2 className="font-serif" style={{ margin: "0 0 4px", fontSize: "1.5rem" }}>
              {mode === "login" ? "Welcome back" : "Create your account"}
            </h2>
            <p style={{ margin: 0, color: "var(--ink-secondary)", fontSize: "0.92rem" }}>
              {mode === "login"
                ? "Sign in with your User ID and password."
                : "Choose your role and set up your Care Circle login."}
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

          <form onSubmit={handleSubmit} className="cc-stack" autoComplete="on">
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
                    placeholder="Enter your full name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
              </>
            )}

            <div className="cc-field">
              <label className="cc-label" htmlFor="cc-auth-username">
                User ID
              </label>
              <input
                id="cc-auth-username"
                name="username"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                className="cc-input"
                placeholder="Enter your User ID"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
              />
            </div>

            <div className="cc-field">
              <label className="cc-label" htmlFor="cc-auth-password">
                Password
              </label>
              <div style={{ position: "relative" }}>
                <input
                  id="cc-auth-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  className="cc-input"
                  style={{ paddingRight: 68 }}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  style={{
                    position: "absolute",
                    right: 10,
                    top: "50%",
                    transform: "translateY(-50%)",
                    border: "none",
                    background: "transparent",
                    color: "var(--green-primary)",
                    fontWeight: 700,
                    fontSize: "0.82rem",
                    padding: "6px 8px",
                  }}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {mode === "register" && (
              <>
                <div className="cc-field">
                  <label className="cc-label" htmlFor="cc-reg-phone">
                    Phone Number (optional)
                  </label>
                  <input
                    id="cc-reg-phone"
                    type="tel"
                    className="cc-input"
                    placeholder="Enter phone number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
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

            <button type="submit" className="cc-btn cc-btn-primary" disabled={busy}>
              <IconUser size={18} />
              <span>
                {busy
                  ? mode === "login"
                    ? "Signing in..."
                    : "Creating account..."
                  : mode === "login"
                    ? "Sign In"
                    : "Create Account"}
              </span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
