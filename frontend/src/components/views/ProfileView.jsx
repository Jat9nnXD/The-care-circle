import {
  IconAlert,
  IconBell,
  IconCalendar,
  IconLogOut,
  IconPhone,
  IconShield,
  IconUser,
} from "../ui/Icons";
import { MedicalSummaryCards } from "../ui/shared";
import FamilyConnectCard from "../ui/FamilyConnectCard";

export default function ProfileView({
  user,
  medical,
  familyLinks = null,
  activePatientId = "older_adult",
  onRegenerateFamilyCode,
  onConnectFamilyCode,
  onSelectSenior,
  browserNotifPerm,
  onEnableBrowserNotifications,
  onOpenEmergency,
  onOpenAppointments,
  onLogout,
}) {
  const isSenior = user.role === "older_adult";

  return (
    <div className="cc-stack view-enter">
      {/* User Identity Hero Card */}
      <section className="cc-hero-card">
        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <div className="cc-avatar cc-avatar-lg cc-avatar-hero">{user.initials || "CC"}</div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <span className="cc-hero-meta" style={{ marginBottom: 8 }}>
              <IconUser size={14} />
              <span>{isSenior ? "Senior Mode" : "Caregiver Mode"}</span>
            </span>
            <h2 className="font-serif" style={{ margin: "4px 0 2px", fontSize: "1.55rem" }}>
              {user.name}
            </h2>
            <p className="cc-hero-sub">
              {user.role_label || user.subtitle || "Care Circle Member"}
              {user.phone ? ` · ${user.phone}` : ""}
            </p>
          </div>
        </div>
      </section>

      {/* Parent-to-Child / Caregiver Family Connect Code */}
      <FamilyConnectCard
        user={user}
        familyLinks={familyLinks}
        activePatientId={activePatientId}
        onRegenerateCode={onRegenerateFamilyCode}
        onConnectCode={onConnectFamilyCode}
        onSelectSenior={onSelectSenior}
      />

      {/* Emergency Assistance Shortcut */}
      <section className="cc-sos-card" style={{ textAlign: "left" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap" }}>
          <div>
            <p style={{ margin: 0, fontWeight: 700, fontSize: "1.08rem", color: "var(--emergency-dark)" }}>
              Emergency Assistance &amp; SOS
            </p>
            <p style={{ margin: "4px 0 0", fontSize: "0.92rem", color: "var(--ink-secondary)" }}>
              Access the 1-tap SOS alert button, emergency contacts, and safety instructions.
            </p>
          </div>
          <button type="button" className="cc-btn cc-btn-emergency" onClick={onOpenEmergency}>
            <IconAlert size={18} />
            <span>Open Emergency Screen</span>
          </button>
        </div>
      </section>

      {/* Verified Medical Summary */}
      <MedicalSummaryCards medical={medical} />

      {/* Preferences & Shortcuts */}
      <section className="cc-card">
        <h3 className="cc-section-title" style={{ marginBottom: 12 }}>
          Account &amp; Preferences
        </h3>
        <div className="cc-stack">
          {onOpenAppointments && (
            <div className="cc-list-row">
              <div>
                <p style={{ margin: 0, fontWeight: 600 }}>Doctor Appointments</p>
                <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
                  View, book, or reschedule upcoming clinic visits
                </p>
              </div>
              <button type="button" className="cc-btn cc-btn-secondary cc-btn-sm" onClick={onOpenAppointments}>
                <IconCalendar size={15} />
                <span>Open</span>
              </button>
            </div>
          )}

          <div className="cc-list-row">
            <div>
              <p style={{ margin: 0, fontWeight: 600 }}>Browser Reminder Alerts</p>
              <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
                Status: {browserNotifPerm === "granted" ? "Enabled" : browserNotifPerm === "denied" ? "Blocked in browser" : "Not enabled"}
              </p>
            </div>
            {browserNotifPerm === "default" && (
              <button
                type="button"
                className="cc-btn cc-btn-outline cc-btn-sm"
                onClick={onEnableBrowserNotifications}
              >
                <IconBell size={15} />
                <span>Enable</span>
              </button>
            )}
          </div>

          <div className="cc-list-row">
            <div>
              <p style={{ margin: 0, fontWeight: 600 }}>Registered Phone</p>
              <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
                {user.phone || "Not provided"}
              </p>
            </div>
            <span className="cc-badge cc-badge-ok">
              <IconPhone size={12} />
              <span>Verified</span>
            </span>
          </div>

          <div className="cc-list-row">
            <div>
              <p style={{ margin: 0, fontWeight: 600 }}>Safety &amp; Privacy</p>
              <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
                Role-scoped access · Care Circle never invents medical advice
              </p>
            </div>
            <span className="cc-badge cc-badge-neutral">
              <IconShield size={12} />
              <span>Protected</span>
            </span>
          </div>
        </div>

        <div style={{ marginTop: 18, paddingTop: 16, borderTop: "1px solid var(--border)" }}>
          <button type="button" className="cc-btn cc-btn-outline" style={{ width: "100%" }} onClick={onLogout}>
            <IconLogOut size={17} />
            <span>Sign Out of Care Circle</span>
          </button>
        </div>
      </section>
    </div>
  );
}
