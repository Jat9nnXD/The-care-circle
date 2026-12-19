import { useState } from "react";
import { IconCareCross, IconShield } from "../components/Icons";
import { PROFILES } from "../data/mockData";

export default function LoginPage({ onLogin }) {
  const [selectedId, setSelectedId] = useState("older_adult");

  const activeProfile = PROFILES.find((p) => p.id === selectedId) || PROFILES[0];

  function handleContinue() {
    onLogin(activeProfile);
  }

  return (
    <main className="page-content view-enter" style={{ justifyContent: "center" }}>
      <div className="login-brand-row">
        <div className="brand-mark" style={{ width: 48, height: 48, borderRadius: 14 }}>
          <IconCareCross size={26} />
        </div>
        <div>
          <h1 className="login-brand-name">The Care Circle</h1>
          <p className="login-brand-tagline">Family Care Coordination</p>
        </div>
      </div>

      <div>
        <h2 className="page-heading">Who is using this phone?</h2>
        <p className="page-lead">
          Tap your name below to open your home screen. No complicated menus.
        </p>
      </div>

      <section className="panel-tight" aria-label="Choose who is signing in">
        <div className="profile-list">
          {PROFILES.map((profile) => {
            const isSelected = profile.id === selectedId;
            return (
              <button
                key={profile.id}
                type="button"
                className={`profile-row ${isSelected ? "is-selected" : ""}`}
                onClick={() => setSelectedId(profile.id)}
                aria-pressed={isSelected}
              >
                <div
                  className={`avatar avatar-circle ${isSelected ? "avatar-solid" : ""}`}
                >
                  {profile.initials}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p className="row-title">{profile.name}</p>
                  <p className="row-meta">{profile.roleLabel}</p>
                  <p className="row-meta" style={{ fontSize: "0.86rem", marginTop: 3 }}>
                    {profile.subtitle}
                  </p>
                </div>
                <div className="radio-ring" aria-hidden="true">
                  {isSelected && <div className="radio-dot" />}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <button type="button" className="btn btn-primary" onClick={handleContinue}>
        Continue as {activeProfile.name}
      </button>

      <div className="permission-box">
        <span style={{ color: "var(--blue-700)", flexShrink: 0, marginTop: 2 }}>
          <IconShield size={18} />
        </span>
        <span>
          Only people on the <strong>Authorised People</strong> list can view requests or health notes. Real account sign-in will connect to the backend in a later step.
        </span>
      </div>
    </main>
  );
}
