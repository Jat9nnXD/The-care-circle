import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  IconActivity,
  IconAlert,
  IconBell,
  IconCheck,
  IconCheckAll,
  IconMedical,
  IconPeople,
  IconPhone,
  IconPlus,
  IconSearch,
  IconShield,
  IconTrash,
  IconX,
} from "./Icons";
import { formatRelativeTime } from "../../utils/format";

/* ---------- Accessible Confirmation Dialog ---------- */
export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}) {
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const prev = document.activeElement;
    cancelRef.current?.focus();

    function onKeyDown(e) {
      if (e.key === "Escape" && !busy) onCancel?.();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (prev && typeof prev.focus === "function") prev.focus();
    };
  }, [open, busy, onCancel]);

  if (!open) return null;

  return createPortal(
    <div
      className="cc-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cc-confirm-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel?.();
      }}
    >
      <div className="cc-modal">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 10 }}>
          <h3 id="cc-confirm-title" className="font-serif" style={{ margin: 0, fontSize: "1.25rem" }}>
            {title}
          </h3>
          <button
            type="button"
            className="cc-btn cc-btn-outline cc-btn-sm"
            onClick={onCancel}
            disabled={busy}
            aria-label="Close dialog"
          >
            <IconX size={16} />
          </button>
        </div>

        <p style={{ margin: "0 0 20px", color: "var(--ink-secondary)", fontSize: "0.96rem" }}>
          {message}
        </p>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
          <button
            ref={cancelRef}
            type="button"
            className="cc-btn cc-btn-outline"
            onClick={onCancel}
            disabled={busy}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`cc-btn ${danger ? "cc-btn-emergency" : "cc-btn-primary"}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? "Working..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ---------- KPI Summary Card ---------- */
export function KpiCard({ label, value, hint, tone = "default", active = false, onClick }) {
  const toneStyles = {
    default: { bg: "var(--bg-surface)", border: "var(--border)", color: "var(--ink-primary)" },
    green: { bg: "var(--green-soft)", border: "var(--green-soft-border)", color: "var(--green-primary)" },
    warn: { bg: "var(--warn-bg)", border: "var(--warn-border)", color: "var(--warn)" },
    alert: { bg: "var(--emergency-bg)", border: "var(--emergency-border)", color: "var(--emergency-dark)" },
  }[tone] || { bg: "var(--bg-surface)", border: "var(--border)", color: "var(--ink-primary)" };

  const sharedStyle = {
    background: toneStyles.bg,
    border: `1.5px solid ${active ? "var(--green-primary)" : toneStyles.border}`,
    borderRadius: "var(--radius-md)",
    padding: "16px",
    textAlign: "left",
    display: "flex",
    flexDirection: "column",
    gap: 4,
    width: "100%",
    boxShadow: "var(--shadow-card)",
  };

  const content = (
    <>
      <span style={{ fontSize: "0.82rem", fontWeight: 600, color: "var(--ink-secondary)" }}>
        {label}
      </span>
      <span
        className="font-serif"
        style={{ fontSize: "1.65rem", fontWeight: 700, color: toneStyles.color, lineHeight: 1.15 }}
      >
        {value}
      </span>
      {hint && (
        <span style={{ fontSize: "0.78rem", color: "var(--ink-muted)" }}>{hint}</span>
      )}
    </>
  );

  if (onClick) {
    return (
      <button type="button" style={sharedStyle} aria-pressed={active} onClick={onClick}>
        {content}
      </button>
    );
  }
  return <div style={sharedStyle}>{content}</div>;
}

/* ---------- Verified Medical Summary Cards ---------- */
export function MedicalSummaryCards({ medical }) {
  if (!medical) return null;
  const allergies = Array.isArray(medical.allergies) ? medical.allergies : [];
  const conditions = Array.isArray(medical.conditions) ? medical.conditions : [];

  return (
    <div className="cc-card">
      <div className="cc-section-head">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span className="cc-action-icon">
            <IconMedical size={20} />
          </span>
          <div>
            <h3 className="cc-section-title">Verified Medical Summary</h3>
            <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--ink-muted)" }}>
              From your Care Circle health profile
            </p>
          </div>
        </div>
        {medical.blood_group && (
          <span className="cc-badge cc-badge-alert">Blood Group: {medical.blood_group}</span>
        )}
      </div>

      <div className="cc-grid-2" style={{ marginTop: 12 }}>
        <div className="cc-card-warm" style={{ padding: 14 }}>
          <p style={{ margin: "0 0 4px", fontSize: "0.8rem", fontWeight: 600, color: "var(--ink-muted)" }}>
            Primary Doctor
          </p>
          <p style={{ margin: 0, fontWeight: 700 }}>{medical.primary_doctor || "Not listed"}</p>
          <p style={{ margin: "2px 0 0", fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
            {medical.clinic_name || "Clinic not listed"}
          </p>
          {medical.doctor_phone && (
            <a
              href={`tel:${medical.doctor_phone}`}
              className="cc-btn cc-btn-outline cc-btn-sm"
              style={{ marginTop: 10, textDecoration: "none" }}
            >
              <IconPhone size={15} />
              <span>Call Doctor</span>
            </a>
          )}
        </div>

        <div className="cc-card-warm" style={{ padding: 14 }}>
          <p style={{ margin: "0 0 6px", fontSize: "0.8rem", fontWeight: 600, color: "var(--ink-muted)" }}>
            Known Allergies &amp; Conditions
          </p>
          {allergies.length > 0 && (
            <p style={{ margin: "0 0 6px", fontSize: "0.88rem", color: "var(--emergency-dark)", fontWeight: 600 }}>
              Allergies: {allergies.join(", ")}
            </p>
          )}
          {conditions.length > 0 ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {conditions.map((c) => (
                <span key={c.name} className="cc-badge cc-badge-neutral">
                  {c.name}
                </span>
              ))}
            </div>
          ) : (
            <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--ink-muted)" }}>
              No conditions recorded.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

/* ---------- Notifications Panel ---------- */
export function NotificationsPanel({
  notifications = [],
  onMarkRead,
  onMarkAllRead,
  title = "Alerts & Updates",
}) {
  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <section className="cc-card" aria-label={title}>
      <div className="cc-section-head">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <IconBell size={19} />
          <h3 className="cc-section-title">{title}</h3>
          {unreadCount > 0 && (
            <span className="cc-badge cc-badge-alert">{unreadCount} new</span>
          )}
        </div>
        {onMarkAllRead && unreadCount > 0 && (
          <button
            type="button"
            className="cc-btn cc-btn-outline cc-btn-sm"
            onClick={onMarkAllRead}
          >
            <IconCheckAll size={15} />
            <span>Mark all read</span>
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <p style={{ margin: 0, color: "var(--ink-muted)", fontSize: "0.94rem" }}>
          No notifications right now.
        </p>
      ) : (
        <div>
          {notifications.slice(0, 8).map((item) => {
            const sev = item.severity || item.level || "info";
            const badgeCls =
              sev === "urgent" || sev === "alert"
                ? "cc-badge-alert"
                : sev === "warning" || sev === "warn"
                  ? "cc-badge-warn"
                  : sev === "success"
                    ? "cc-badge-ok"
                    : "cc-badge-info";
            const badgeLabel =
              sev === "urgent" || sev === "alert"
                ? "Urgent"
                : sev === "warning" || sev === "warn"
                  ? "Attention"
                  : sev === "success"
                    ? "Done"
                    : "Update";
            return (
            <div key={item.id} className="cc-list-row">
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <span className={`cc-badge ${badgeCls}`}>{badgeLabel}</span>
                  {!item.read && (
                    <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--green-primary)" }}>
                      Unread
                    </span>
                  )}
                  <span style={{ fontSize: "0.78rem", color: "var(--ink-muted)" }}>
                    {formatRelativeTime(item.created_at)}
                  </span>
                </div>
                {item.title && (
                  <p style={{ margin: "6px 0 0", fontWeight: 700, fontSize: "0.94rem" }}>
                    {item.title}
                  </p>
                )}
                <p style={{ margin: item.title ? "2px 0 0" : "6px 0 0", fontWeight: item.read ? 400 : 500, fontSize: "0.92rem", color: item.title ? "var(--ink-secondary)" : "var(--ink-primary)" }}>
                  {item.message}
                </p>
              </div>
              {!item.read && onMarkRead && (
                <button
                  type="button"
                  className="cc-btn cc-btn-outline cc-btn-sm"
                  onClick={() => onMarkRead(item.id)}
                >
                  <IconCheck size={14} />
                  <span>Read</span>
                </button>
              )}
            </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

/* ---------- Unified Activity Timeline ---------- */
export function ActivityTimeline({ requests = [], checkIns = [], pharmacyOrders = [], limit = 6 }) {
  const items = useMemo(() => {
    const combined = [];
    for (const r of requests) {
      combined.push({
        id: `req-${r.id}`,
        time: r.updated_at || r.created_at,
        title: `${r.category || "Care Request"}: ${r.title || r.details || r.description || "Assistance requested"}`,
        meta: r.status === "escalated" ? "Escalated to family" : `Status: ${r.status}`,
        tone: r.status === "escalated" ? "alert" : r.status === "completed" ? "ok" : "info",
      });
    }
    for (const c of checkIns) {
      const checkState = c.state || c.status;
      combined.push({
        id: `chk-${c.id}`,
        time: c.created_at,
        title: checkState === "fine" ? "Daily check-in: Feeling fine" : "Daily check-in: Requested check-in",
        meta: c.note || "Routine wellness check",
        tone: checkState === "fine" ? "ok" : "warn",
      });
    }
    for (const o of pharmacyOrders) {
      combined.push({
        id: `ord-${o.id}`,
        time: o.updated_at || o.created_at,
        title: `Pharmacy order (${o.pharmacy_name || "Test Pharmacy"})`,
        meta: `Order status: ${o.status}`,
        tone: o.status === "delivered" ? "ok" : "info",
      });
    }
    return combined
      .sort((a, b) => new Date(b.time || 0) - new Date(a.time || 0))
      .slice(0, limit);
  }, [requests, checkIns, pharmacyOrders, limit]);

  return (
    <section className="cc-card" aria-label="Recent activity">
      <div className="cc-section-head">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <IconActivity size={19} />
          <h3 className="cc-section-title">Recent Activity</h3>
        </div>
      </div>

      {items.length === 0 ? (
        <p style={{ margin: 0, color: "var(--ink-muted)" }}>No recent activity recorded yet.</p>
      ) : (
        <div>
          {items.map((item) => (
            <div key={item.id} className="cc-list-row">
              <div style={{ minWidth: 0, flex: 1 }}>
                <p style={{ margin: 0, fontWeight: 600, fontSize: "0.95rem" }}>{item.title}</p>
                <p style={{ margin: "2px 0 0", fontSize: "0.84rem", color: "var(--ink-secondary)" }}>
                  {item.meta}
                </p>
              </div>
              <span style={{ fontSize: "0.78rem", color: "var(--ink-muted)", whiteSpace: "nowrap" }}>
                {formatRelativeTime(item.time)}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/* ---------- Authorised Circle / Family & Caregivers ---------- */
export function AuthorisedPeopleSection({
  people = [],
  canManage = false,
  onAddPerson,
  onDeletePerson,
}) {
  const [query, setQuery] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [relation, setRelation] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState("Family Member");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return people;
    return people.filter(
      (p) =>
        (p.name || "").toLowerCase().includes(q) ||
        (p.relation || "").toLowerCase().includes(q) ||
        (p.role || "").toLowerCase().includes(q)
    );
  }, [people, query]);

  async function handleAdd(e) {
    e.preventDefault();
    if (!name.trim() || !relation.trim() || !phone.trim()) {
      setError("Please enter name, relation, and phone number.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onAddPerson({
        name: name.trim(),
        relation: relation.trim(),
        phone: phone.trim(),
        role,
      });
      setName("");
      setRelation("");
      setPhone("");
      setShowAdd(false);
    } catch (err) {
      setError(err?.message || "Could not add person.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await onDeletePerson(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <section className="cc-card" aria-label="Care Circle members">
      <div className="cc-section-head">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <IconPeople size={19} />
          <h3 className="cc-section-title">Trusted Care Circle</h3>
        </div>
        {canManage && onAddPerson && (
          <button
            type="button"
            className="cc-btn cc-btn-secondary cc-btn-sm"
            onClick={() => setShowAdd((v) => !v)}
          >
            <IconPlus size={15} />
            <span>{showAdd ? "Close" : "Add Person"}</span>
          </button>
        )}
      </div>

      <div style={{ position: "relative", marginBottom: 14 }}>
        <span
          style={{
            position: "absolute",
            left: 14,
            top: "50%",
            transform: "translateY(-50%)",
            color: "var(--ink-muted)",
            pointerEvents: "none",
          }}
        >
          <IconSearch size={16} />
        </span>
        <input
          type="search"
          className="cc-input"
          style={{ paddingLeft: 40 }}
          placeholder="Search family or caregivers..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search trusted people"
        />
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="cc-card-warm" style={{ marginBottom: 16 }}>
          <div className="cc-stack">
            {error && (
              <div className="cc-notice cc-notice-danger" role="alert">
                <IconAlert size={16} />
                <span>{error}</span>
              </div>
            )}
            <div className="cc-grid-2">
              <div className="cc-field">
                <label className="cc-label">Full Name</label>
                <input
                  className="cc-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Meera Sharma"
                />
              </div>
              <div className="cc-field">
                <label className="cc-label">Relation</label>
                <input
                  className="cc-input"
                  value={relation}
                  onChange={(e) => setRelation(e.target.value)}
                  placeholder="e.g. Daughter, Nurse"
                />
              </div>
              <div className="cc-field">
                <label className="cc-label">Phone Number</label>
                <input
                  className="cc-input"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98201..."
                />
              </div>
              <div className="cc-field">
                <label className="cc-label">Role</label>
                <select className="cc-select" value={role} onChange={(e) => setRole(e.target.value)}>
                  <option value="Family Member">Family Member</option>
                  <option value="Caregiver">Caregiver</option>
                  <option value="Doctor">Doctor</option>
                </select>
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="submit" className="cc-btn cc-btn-primary" disabled={busy}>
                {busy ? "Saving..." : "Save Member"}
              </button>
            </div>
          </div>
        </form>
      )}

      {filtered.length === 0 ? (
        <p style={{ margin: 0, color: "var(--ink-muted)" }}>No matching members found.</p>
      ) : (
        <div>
          {filtered.map((person) => (
            <div key={person.id} className="cc-list-row">
              <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                <div className="cc-avatar">{person.initials || person.name?.slice(0, 2).toUpperCase()}</div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <p style={{ margin: 0, fontWeight: 700 }}>{person.name}</p>
                    {person.primary && (
                      <span className="cc-badge cc-badge-ok">
                        <IconShield size={12} />
                        <span>Primary</span>
                      </span>
                    )}
                  </div>
                  <p style={{ margin: "2px 0 0", fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
                    {person.relation} · {person.role}
                  </p>
                  <p style={{ margin: "2px 0 0", fontSize: "0.82rem", color: "var(--ink-muted)" }}>
                    {person.phone}
                  </p>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                <a
                  href={`tel:${person.phone}`}
                  className="cc-btn cc-btn-secondary cc-btn-sm"
                  style={{ textDecoration: "none" }}
                >
                  <IconPhone size={15} />
                  <span>Call</span>
                </a>
                {canManage && onDeletePerson && !person.primary && (
                  <button
                    type="button"
                    className="cc-btn cc-btn-outline cc-btn-sm"
                    onClick={() => setDeleteTarget(person)}
                    aria-label={`Remove ${person.name}`}
                  >
                    <IconTrash size={15} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remove Trusted Person"
        message={`Are you sure you want to remove ${deleteTarget?.name} from your Care Circle?`}
        confirmLabel="Remove"
        danger
        busy={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </section>
  );
}
