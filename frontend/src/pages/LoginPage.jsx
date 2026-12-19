import { useRef, useState } from "react";
import { IconCareCross, IconCheck, IconShield } from "../components/Icons";
import { PROFILES } from "../data/mockData";

export default function LoginPage({ onLogin }) {
  const [selectedId, setSelectedId] = useState(PROFILES[0].id);
  const optionRefs = useRef([]);
  const activeProfile = PROFILES.find((p) => p.id === selectedId) || PROFILES[0];
  const activeRoleLabel = activeProfile.role_label || activeProfile.roleLabel;

  function selectByIndex(index) {
    const wrapped = (index + PROFILES.length) % PROFILES.length;
    setSelectedId(PROFILES[wrapped].id);
    optionRefs.current[wrapped]?.focus();
  }

  function handleRadioKeyDown(event, index) {
    switch (event.key) {
      case "ArrowDown":
      case "ArrowRight":
        event.preventDefault();
        selectByIndex(index + 1);
        break;
      case "ArrowUp":
      case "ArrowLeft":
        event.preventDefault();
        selectByIndex(index - 1);
        break;
      case "Home":
        event.preventDefault();
        selectByIndex(0);
        break;
      case "End":
        event.preventDefault();
        selectByIndex(PROFILES.length - 1);
        break;
      default:
        break;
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
                  Family Care Coordination
                </p>
              </div>
            </div>

            <h1 className="login-title">Calm, reliable care for everyone in the circle.</h1>
            <p className="login-desc">
              One shared workspace where older adults ask for help easily, families assign trusted caregivers, and daily routines stay clear.
            </p>
          </div>

          <ul className="login-points">
            <li>
              <span style={{ color: "var(--brand)", flexShrink: 0, marginTop: 2 }}>
                <IconCheck size={16} />
              </span>
              <span>Voice and text help requests with guided missing-detail clarification</span>
            </li>
            <li>
              <span style={{ color: "var(--brand)", flexShrink: 0, marginTop: 2 }}>
                <IconCheck size={16} />
              </span>
              <span>Live caregiver assignment, task acceptance, and escalation tracking</span>
            </li>
            <li>
              <span style={{ color: "var(--brand)", flexShrink: 0, marginTop: 2 }}>
                <IconCheck size={16} />
              </span>
              <span>Medical summary, allergy alerts, authorised contacts, and test pharmacy</span>
            </li>
          </ul>
        </section>

        <section className="login-picker">
          <div>
            <p className="section-label">Workspace Access</p>
            <h2 className="page-heading">Choose your workspace</h2>
            <p className="page-lead">
              Pick a role to open their dashboard. You can switch roles anytime from the sidebar.
            </p>
          </div>

          <div className="profile-list" role="radiogroup" aria-label="Choose a workspace role">
            {PROFILES.map((profile, index) => {
              const isSelected = profile.id === selectedId;
              const roleLabel = profile.role_label || profile.roleLabel;
              return (
                <button
                  key={profile.id}
                  ref={(el) => {
                    optionRefs.current[index] = el;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  className={`profile-row ${isSelected ? "is-selected" : ""}`}
                  onClick={() => setSelectedId(profile.id)}
                  onKeyDown={(event) => handleRadioKeyDown(event, index)}
                >
                  <div className={`avatar avatar-circle ${isSelected ? "avatar-solid" : ""}`}>
                    {profile.initials}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p className="row-title">{profile.name}</p>
                    <p
                      className="row-meta"
                      style={{
                        fontWeight: 600,
                        color: isSelected ? "var(--brand)" : "var(--ink-700)",
                      }}
                    >
                      {roleLabel}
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

          <button
            type="button"
            className="btn btn-primary"
            onClick={() => onLogin(activeProfile)}
          >
            Open {activeRoleLabel} Workspace
          </button>

          <div className="permission-box">
            <span style={{ color: "var(--brand)", flexShrink: 0, marginTop: 2 }}>
              <IconShield size={16} />
            </span>
            <span>
              Demo workspace switcher — no real passwords are required here. Only authorised people appear inside care coordination lists.
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
