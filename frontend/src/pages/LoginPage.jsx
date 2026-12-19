import { useState } from "react";
import { IconCareCross, IconCheck, IconShield } from "../components/Icons";
import { PROFILES } from "../data/mockData";

export default function LoginPage({ onLogin }) {
  const [selectedId, setSelectedId] = useState("older_adult");
  const activeProfile = PROFILES.find((p) => p.id === selectedId) || PROFILES[0];

  return (
    <div className="login-shell">
      <div className="login-frame view-enter">
        <section className="login-intro">
          <div>
            <div className="login-brand" style={{ marginBottom: 28 }}>
              <div className="brand-mark brand-mark-light">
                <IconCareCross size={22} />
              </div>
              <div>
                <p style={{ margin: 0, fontWeight: 700, fontSize: "1.1rem" }}>The Care Circle</p>
                <p style={{ margin: 0, fontSize: "0.84rem", color: "#cfe2ec" }}>Family Care Coordination</p>
              </div>
            </div>

            <h1 className="login-title">Calm, reliable care for everyone in the circle.</h1>
            <p className="login-desc">
              One shared workspace where older adults ask for help easily, families assign trusted caregivers, and nothing slips through the cracks.
            </p>
          </div>

          <ul className="login-points">
            <li>
              <IconCheck size={17} />
              <span>Voice & text requests with smart missing-detail clarification</span>
            </li>
            <li>
              <IconCheck size={17} />
              <span>Live assignment, caregiver acceptance, and escalation alerts</span>
            </li>
            <li>
              <IconCheck size={17} />
              <span>Medical summary, allergies, authorised people & test pharmacy</span>
            </li>
          </ul>
        </section>

        <section className="login-picker">
          <div>
            <h2 className="page-heading">Choose your workspace</h2>
            <p className="page-lead">
              Select a role to open their live dashboard. You can switch between roles anytime from the sidebar.
            </p>
          </div>

          <div className="profile-list" role="radiogroup" aria-label="User profile">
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
                  <div className={`avatar avatar-circle ${isSelected ? "avatar-solid" : ""}`}>
                    {profile.initials}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p className="row-title">{profile.name}</p>
                    <p className="row-meta" style={{ fontWeight: 600, color: isSelected ? "var(--brand)" : "var(--ink-700)" }}>
                      {profile.roleLabel}
                    </p>
                    <p className="row-meta">{profile.subtitle}</p>
                  </div>
                  <div className="radio-ring" aria-hidden="true">
                    {isSelected && <div className="radio-dot" />}
                  </div>
                </button>
              );
            })}
          </div>

          <button type="button" className="btn btn-primary" onClick={() => onLogin(activeProfile)}>
            Open {activeProfile.roleLabel} Workspace
          </button>

          <div className="permission-box">
            <span style={{ color: "var(--brand)", flexShrink: 0, marginTop: 2 }}>
              <IconShield size={16} />
            </span>
            <span>
              Demo workspace switcher — only authorised people appear inside care coordination lists.
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
