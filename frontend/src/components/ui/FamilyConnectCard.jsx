import { useState } from "react";
import { IconAlert, IconCheck, IconPeople, IconRefresh, IconShield } from "./Icons";

export default function FamilyConnectCard({
  user,
  familyLinks = null,
  activePatientId = "older_adult",
  onRegenerateCode,
  onConnectCode,
  onSelectSenior,
}) {
  const isSenior = user?.role === "older_adult";
  const [codeInput, setCodeInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const myCode = familyLinks?.my_code || "";
  const linkedMembers = Array.isArray(familyLinks?.linked_members)
    ? familyLinks.linked_members
    : [];
  const linkedSeniors = Array.isArray(familyLinks?.linked_seniors)
    ? familyLinks.linked_seniors
    : [];

  async function handleCopy() {
    if (!myCode) return;
    try {
      await navigator.clipboard.writeText(myCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setNotice(`Your code is ${myCode}`);
    }
  }

  async function handleShare() {
    if (!myCode) return;
    const text = `Join my Care Circle family account using connect code: ${myCode}`;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: "Care Circle Family Code", text });
        return;
      } catch {
        // User cancelled share
      }
    }
    handleCopy();
  }

  async function handleRegenerate() {
    if (!onRegenerateCode) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await onRegenerateCode();
      setNotice("New family connect code generated.");
    } catch (err) {
      setError(err?.message || "Could not generate a new code.");
    } finally {
      setBusy(false);
    }
  }

  async function handleConnect(e) {
    e.preventDefault();
    const cleaned = codeInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (cleaned.length < 4) {
      setError("Please enter the 6-character code from the senior citizen's phone.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const link = await onConnectCode(cleaned);
      setCodeInput("");
      setNotice(`Connected to ${link?.patient_name || "your family member"}!`);
    } catch (err) {
      setError(err?.message || "Invalid connect code. Please check and try again.");
    } finally {
      setBusy(false);
    }
  }

  if (isSenior) {
    return (
      <section className="cc-card-soft" aria-label="Family Connect Code">
        <div className="cc-section-head" style={{ marginBottom: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <IconShield size={19} />
            <h3 className="cc-section-title">Your Family Connect Code</h3>
          </div>
          <span className="cc-badge cc-badge-ok">Parent Code</span>
        </div>

        <p style={{ margin: "0 0 14px", fontSize: "0.92rem", color: "var(--ink-secondary)" }}>
          Share this code with your son, daughter, or caregiver so they can connect their app to your Care Circle.
        </p>

        <div
          style={{
            background: "var(--bg-surface)",
            border: "2px dashed var(--green-primary)",
            borderRadius: "var(--radius-lg)",
            padding: "18px 14px",
            textAlign: "center",
            marginBottom: 14,
          }}
        >
          <p
            style={{
              margin: 0,
              fontFamily: "var(--font-sans)",
              fontSize: "2rem",
              fontWeight: 800,
              letterSpacing: "0.28em",
              color: "var(--green-primary)",
              paddingLeft: "0.28em",
            }}
          >
            {myCode || "------"}
          </p>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: linkedMembers.length > 0 ? 14 : 0 }}>
          <button type="button" className="cc-btn cc-btn-primary cc-btn-sm cc-btn-pill" onClick={handleCopy} disabled={!myCode}>
            <IconCheck size={15} />
            <span>{copied ? "Copied!" : "Copy Code"}</span>
          </button>
          <button type="button" className="cc-btn cc-btn-secondary cc-btn-sm cc-btn-pill" onClick={handleShare} disabled={!myCode}>
            <IconPeople size={15} />
            <span>Share Code</span>
          </button>
          <button type="button" className="cc-btn cc-btn-outline cc-btn-sm cc-btn-pill" onClick={handleRegenerate} disabled={busy}>
            <IconRefresh size={15} />
            <span>{busy ? "Updating..." : "New Code"}</span>
          </button>
        </div>

        {notice && (
          <div className="cc-notice cc-notice-ok" role="status" style={{ marginTop: 10 }}>
            <IconCheck size={16} />
            <span>{notice}</span>
          </div>
        )}
        {error && (
          <div className="cc-notice cc-notice-danger" role="alert" style={{ marginTop: 10 }}>
            <IconAlert size={16} />
            <span>{error}</span>
          </div>
        )}

        {linkedMembers.length > 0 && (
          <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--green-soft-border)" }}>
            <p style={{ margin: "0 0 8px", fontWeight: 700, fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
              Connected via your code ({linkedMembers.length})
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              {linkedMembers.map((m) => (
                <div
                  key={m.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    background: "var(--bg-surface)",
                    borderRadius: "var(--radius-sm)",
                    padding: "8px 12px",
                  }}
                >
                  <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>{m.member_name}</span>
                  <span className="cc-badge cc-badge-neutral">{m.member_role}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    );
  }

  return (
    <section className="cc-card-soft" aria-label="Connect to Parent or Senior">
      <div className="cc-section-head" style={{ marginBottom: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <IconPeople size={19} />
          <h3 className="cc-section-title">Connect with Family Member</h3>
        </div>
        <span className="cc-badge cc-badge-info">Enter Code</span>
      </div>

      <p style={{ margin: "0 0 12px", fontSize: "0.92rem", color: "var(--ink-secondary)" }}>
        Ask your parent / senior citizen for their 6-character code (shown in their Profile or Family tab) to link accounts.
      </p>

      <form onSubmit={handleConnect} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input
          className="cc-input"
          style={{
            flex: "1 1 180px",
            textTransform: "uppercase",
            letterSpacing: "0.18em",
            fontWeight: 700,
          }}
          maxLength={10}
          placeholder="e.g. 84K29M"
          value={codeInput}
          onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
          aria-label="Enter parent connect code"
        />
        <button type="submit" className="cc-btn cc-btn-primary" disabled={busy}>
          <IconCheck size={17} />
          <span>{busy ? "Linking..." : "Connect"}</span>
        </button>
      </form>

      {notice && (
        <div className="cc-notice cc-notice-ok" role="status" style={{ marginTop: 12 }}>
          <IconCheck size={16} />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="cc-notice cc-notice-danger" role="alert" style={{ marginTop: 12 }}>
          <IconAlert size={16} />
          <span>{error}</span>
        </div>
      )}

      {linkedSeniors.length > 0 && (
        <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--green-soft-border)" }}>
          <p style={{ margin: "0 0 8px", fontWeight: 700, fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
            Connected Seniors ({linkedSeniors.length})
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {linkedSeniors.map((s) => {
              const isSelected = activePatientId === s.patient_id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSelectSenior?.(s.patient_id)}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    background: isSelected ? "var(--green-primary)" : "var(--bg-surface)",
                    color: isSelected ? "#ffffff" : "var(--ink-primary)",
                    border: "1px solid var(--green-soft-border)",
                    borderRadius: "var(--radius-sm)",
                    padding: "10px 14px",
                    textAlign: "left",
                    fontWeight: 600,
                  }}
                >
                  <span>{s.patient_name || s.patient_id}</span>
                  <span style={{ fontSize: "0.78rem", opacity: 0.9 }}>
                    {isSelected ? "Active" : "Switch"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
