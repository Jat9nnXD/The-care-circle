import { useState } from "react";
import { IconAlert, IconArrowLeft, IconCheck, IconPhone, IconShield } from "../ui/Icons";

export default function EmergencyView({
  user,
  medical,
  authorisedPeople = [],
  sosBusy = false,
  sosResult = null,
  sosError = "",
  onTriggerSos,
  onBack,
}) {
  const [reason, setReason] = useState("");
  const primaryContact = authorisedPeople.find((p) => p.primary) || authorisedPeople[0];
  const otherContacts = authorisedPeople.filter((p) => p.id !== primaryContact?.id).slice(0, 3);

  async function handleSosPress() {
    const note =
      reason.trim() ||
      `1-Tap Emergency SOS triggered by ${user?.name || "Senior Citizen"}.`;
    await onTriggerSos(note);
  }

  return (
    <div className="cc-stack view-enter">
      {onBack && (
        <div>
          <button type="button" className="cc-btn cc-btn-outline cc-btn-sm" onClick={onBack}>
            <IconArrowLeft size={16} />
            <span>Back</span>
          </button>
        </div>
      )}

      {/* Dedicated SOS Action Card */}
      <section className="cc-sos-card" aria-label="Emergency SOS">
        <span className="cc-badge cc-badge-alert" style={{ marginBottom: 12 }}>
          <IconAlert size={14} />
          <span>Emergency Assistance</span>
        </span>
        <h2 className="font-serif" style={{ margin: "0 0 8px", fontSize: "1.6rem" }}>
          Need immediate help?
        </h2>
        <p style={{ margin: "0 auto 22px", maxWidth: 480, color: "var(--ink-secondary)" }}>
          Pressing the SOS button sends an urgent alert through the Care Circle backend to your
          designated caregiver and escalates to family if needed.
        </p>

        <div style={{ marginBottom: 20 }}>
          <button
            type="button"
            className="cc-sos-button"
            disabled={sosBusy}
            onClick={handleSosPress}
            aria-label="Send Emergency SOS Alert"
          >
            <IconAlert size={36} />
            <span>{sosBusy ? "Sending..." : "TAP FOR SOS"}</span>
          </button>
        </div>

        <div style={{ maxWidth: 460, margin: "0 auto", textAlign: "left" }}>
          <label className="cc-label" htmlFor="cc-sos-note" style={{ display: "block", marginBottom: 6 }}>
            Optional note (e.g. chest discomfort, fell down, need medicine)
          </label>
          <input
            id="cc-sos-note"
            className="cc-input"
            placeholder="Describe what happened (optional)..."
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>

        {/* Real Backend Response Status */}
        {sosResult && (
          <div className="cc-notice cc-notice-ok" role="status" style={{ marginTop: 18, textAlign: "left" }}>
            <IconCheck size={18} />
            <div>
              <p style={{ margin: 0, fontWeight: 700 }}>
                Emergency request recorded (ID: {sosResult.id})
              </p>
              <p style={{ margin: "4px 0 0", fontSize: "0.9rem" }}>
                {sosResult.status === "escalated"
                  ? `Escalated directly to ${sosResult.escalated_to || "family contact"}.`
                  : `Assigned to ${sosResult.assigned_to || "designated caregiver"}.`}
                {sosResult.status_note ? ` ${sosResult.status_note}` : ""}
              </p>
            </div>
          </div>
        )}

        {sosError && (
          <div className="cc-notice cc-notice-danger" role="alert" style={{ marginTop: 18, textAlign: "left" }}>
            <IconAlert size={18} />
            <span>{sosError}</span>
          </div>
        )}
      </section>

      {/* Emergency Contacts */}
      <section className="cc-card" aria-label="Emergency Contacts">
        <div className="cc-section-head">
          <h3 className="cc-section-title">Emergency Contacts</h3>
          <span className="cc-badge cc-badge-neutral">1-Tap Call</span>
        </div>

        <div className="cc-grid-2">
          <a
            href="tel:112"
            className="cc-card-warm"
            style={{
              padding: 16,
              textDecoration: "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <div>
              <p style={{ margin: 0, fontWeight: 700, color: "var(--emergency-dark)" }}>
                National Emergency (112)
              </p>
              <p style={{ margin: "2px 0 0", fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
                Police, Fire &amp; Medical Emergency
              </p>
            </div>
            <span className="cc-btn cc-btn-emergency cc-btn-sm">
              <IconPhone size={15} />
              <span>Call 112</span>
            </span>
          </a>

          <a
            href="tel:108"
            className="cc-card-warm"
            style={{
              padding: 16,
              textDecoration: "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <div>
              <p style={{ margin: 0, fontWeight: 700, color: "var(--emergency-dark)" }}>
                Ambulance Service (108)
              </p>
              <p style={{ margin: "2px 0 0", fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
                24/7 Emergency Medical Transport
              </p>
            </div>
            <span className="cc-btn cc-btn-emergency cc-btn-sm">
              <IconPhone size={15} />
              <span>Call 108</span>
            </span>
          </a>

          {primaryContact && (
            <a
              href={`tel:${primaryContact.phone}`}
              className="cc-card-soft"
              style={{
                padding: 16,
                textDecoration: "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <div>
                <p style={{ margin: 0, fontWeight: 700 }}>{primaryContact.name}</p>
                <p style={{ margin: "2px 0 0", fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
                  Primary {primaryContact.relation} · {primaryContact.phone}
                </p>
              </div>
              <span className="cc-btn cc-btn-primary cc-btn-sm">
                <IconPhone size={15} />
                <span>Call</span>
              </span>
            </a>
          )}

          {medical?.doctor_phone && (
            <a
              href={`tel:${medical.doctor_phone}`}
              className="cc-card-warm"
              style={{
                padding: 16,
                textDecoration: "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <div>
                <p style={{ margin: 0, fontWeight: 700 }}>{medical.primary_doctor || "Primary Doctor"}</p>
                <p style={{ margin: "2px 0 0", fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
                  {medical.clinic_name || "Clinic"} · {medical.doctor_phone}
                </p>
              </div>
              <span className="cc-btn cc-btn-secondary cc-btn-sm">
                <IconPhone size={15} />
                <span>Call</span>
              </span>
            </a>
          )}
        </div>

        {otherContacts.length > 0 && (
          <div style={{ marginTop: 14 }}>
            {otherContacts.map((p) => (
              <div key={p.id} className="cc-list-row">
                <div>
                  <p style={{ margin: 0, fontWeight: 600 }}>{p.name}</p>
                  <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--ink-secondary)" }}>
                    {p.relation} · {p.phone}
                  </p>
                </div>
                <a
                  href={`tel:${p.phone}`}
                  className="cc-btn cc-btn-outline cc-btn-sm"
                  style={{ textDecoration: "none" }}
                >
                  <IconPhone size={14} />
                  <span>Call</span>
                </a>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Clear Emergency Instructions */}
      <section className="cc-card" aria-label="Emergency instructions">
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <IconShield size={18} />
          <h3 className="cc-section-title">What to do in an emergency</h3>
        </div>
        <ol style={{ margin: 0, paddingLeft: 20, color: "var(--ink-secondary)", display: "grid", gap: 8 }}>
          <li>Sit or lie down in a safe, comfortable position right away.</li>
          <li>If you feel chest pain, severe dizziness, or difficulty breathing, call 112 or 108 immediately.</li>
          <li>Tap the SOS button above so your caregiver and family receive your alert in Care Circle.</li>
          <li>Keep your phone nearby so your family or caregiver can reach you.</li>
        </ol>
      </section>
    </div>
  );
}
