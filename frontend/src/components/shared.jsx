import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  IconAlert,
  IconCheck,
  IconCheckAll,
  IconPhone,
  IconPlus,
  IconSearch,
  IconShield,
  IconTrash,
  IconX,
} from "./Icons";
import {
  formatRelativeTime,
  formatTimeShort,
  normalizeMedical,
  ORDER_STATUS_META,
  REQUEST_STATUS_META,
} from "../utils/format";

function parseTimestamp(value) {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : ms;
}

export function KpiCard({
  label,
  value,
  foot,
  icon: Icon,
  tone,
  onClick,
  active = false,
  smallValue = false,
}) {
  const toneClass =
    tone === "ok"
      ? "is-ok"
      : tone === "warn"
        ? "is-warn"
        : tone === "alert"
          ? "is-alert"
          : "";

  const content = (
    <>
      <div className="kpi-top">
        <span>{label}</span>
        {Icon && <Icon size={16} />}
      </div>
      <p className={`kpi-value tabular ${smallValue ? "small-text" : ""}`}>{value}</p>
      {foot && <p className="kpi-foot">{foot}</p>}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className={`kpi-card ${toneClass}`}
        aria-pressed={Boolean(active)}
        onClick={onClick}
      >
        {content}
      </button>
    );
  }

  return <div className={`kpi-card ${toneClass}`}>{content}</div>;
}

export function ActivityTimeline({
  requests = [],
  checkIns = [],
  pharmacyOrders = [],
  notifications = [],
  limit = 6,
  emptyText = "No recent activity yet.",
}) {
  const items = useMemo(() => {
    const merged = [];

    for (const req of requests) {
      if (!req) continue;
      const statusMeta = REQUEST_STATUS_META[req.status] || {
        label: req.status || "Open",
        cls: "badge-blue",
      };
      const assignedTo = req.assigned_to || req.assignedTo || "";
      const hasAssignee = assignedTo && assignedTo !== "Not assigned yet";
      const timestamp = req.updated_at || req.updatedAt || req.created_at || req.createdAt || "";
      const dotTone =
        req.status === "escalated"
          ? "alert"
          : req.status === "completed"
            ? "ok"
            : req.status === "pending"
              ? "warn"
              : "";

      merged.push({
        id: `req-${req.id}`,
        category: "Request",
        title: req.title || "Care request",
        meta: [req.category, hasAssignee ? assignedTo : null].filter(Boolean).join(" · "),
        badgeLabel: statusMeta.label,
        badgeCls: statusMeta.cls,
        dotTone,
        timestamp,
        sortMs: parseTimestamp(timestamp),
      });
    }

    for (const chk of checkIns) {
      if (!chk) continue;
      const isFine = chk.state === "fine";
      const timestamp = chk.created_at || chk.createdAt || "";
      merged.push({
        id: `chk-${chk.id}`,
        category: "Check-In",
        title: isFine ? "Daily check-in: Feeling fine" : "Daily check-in: Requested check",
        meta: chk.note || chk.patient_name || "",
        badgeLabel: isFine ? "Fine" : "Needs Check",
        badgeCls: isFine ? "badge-ok" : "badge-warn",
        dotTone: isFine ? "ok" : "warn",
        timestamp,
        sortMs: parseTimestamp(timestamp),
      });
    }

    for (const order of pharmacyOrders) {
      if (!order) continue;
      const statusMeta = ORDER_STATUS_META[order.status] || {
        label: order.status || "Sent",
        cls: "badge-warn",
      };
      const medsCount = Array.isArray(order.medicines) ? order.medicines.length : 0;
      const fulfillmentLabel =
        order.fulfillment === "pickup"
          ? "Pickup"
          : order.fulfillment === "delivery"
            ? "Delivery"
            : null;
      const timestamp = order.updated_at || order.updatedAt || order.created_at || order.createdAt || "";
      const dotTone =
        order.status === "cancelled"
          ? "alert"
          : order.status === "ready" || order.status === "delivered"
            ? "ok"
            : order.status === "sent"
              ? "warn"
              : "";

      merged.push({
        id: `ord-${order.id}`,
        category: "Pharmacy",
        title: order.pharmacy_name || "Test Partner Pharmacy",
        meta: [
          medsCount > 0 ? `${medsCount} item${medsCount === 1 ? "" : "s"}` : null,
          fulfillmentLabel,
          "Demo",
        ]
          .filter(Boolean)
          .join(" · "),
        badgeLabel: statusMeta.label,
        badgeCls: statusMeta.cls,
        dotTone,
        timestamp,
        sortMs: parseTimestamp(timestamp),
      });
    }

    for (const notif of notifications) {
      if (!notif) continue;
      const severity = notif.severity || "info";
      const timestamp = notif.created_at || notif.createdAt || "";
      const badgeCls =
        severity === "urgent"
          ? "badge-alert"
          : severity === "warning"
            ? "badge-warn"
            : severity === "success"
              ? "badge-ok"
              : "badge-blue";
      const dotTone =
        severity === "urgent"
          ? "alert"
          : severity === "warning"
            ? "warn"
            : severity === "success"
              ? "ok"
              : "neutral";

      merged.push({
        id: `notif-${notif.id}`,
        category: "Alert",
        title: notif.title || "Update",
        meta: notif.message || "",
        badgeLabel: severity.charAt(0).toUpperCase() + severity.slice(1),
        badgeCls,
        dotTone,
        timestamp,
        sortMs: parseTimestamp(timestamp),
      });
    }

    merged.sort((a, b) => {
      if (a.sortMs !== null && b.sortMs !== null) return b.sortMs - a.sortMs;
      if (a.sortMs !== null) return -1;
      if (b.sortMs !== null) return 1;
      return 0;
    });

    return merged.slice(0, limit);
  }, [requests, checkIns, pharmacyOrders, notifications, limit]);

  if (items.length === 0) {
    return <div className="empty-state">{emptyText}</div>;
  }

  return (
    <ol className="timeline" aria-label="Recent activity timeline">
      {items.map((item) => (
        <li key={item.id} className="timeline-item">
          <div className="timeline-rail" aria-hidden="true">
            <span className={`timeline-dot ${item.dotTone}`} />
          </div>
          <div className="timeline-body">
            <div className="timeline-head">
              <p className="item-title" style={{ fontSize: "0.91rem" }}>
                {item.title}
              </p>
              {item.timestamp && (
                <span
                  className="timeline-time tabular"
                  title={formatTimeShort(item.timestamp)}
                >
                  {formatRelativeTime(item.timestamp)}
                </span>
              )}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span className={`badge ${item.badgeCls}`}>{item.badgeLabel}</span>
              <span className="item-note" style={{ margin: 0 }}>
                {item.category}
                {item.meta ? ` · ${item.meta}` : ""}
              </span>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  tone = "alert",
  busy = false,
  onConfirm,
  onCancel,
}) {
  const titleId = useId();
  const messageId = useId();
  const cancelBtnRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    previousFocusRef.current = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = setTimeout(() => {
      cancelBtnRef.current?.focus();
    }, 0);

    function handleKeyDown(event) {
      if (event.key === "Escape" && !busy) {
        event.preventDefault();
        onCancel?.();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = prevOverflow;
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === "function") {
        previousFocusRef.current.focus();
      }
    };
  }, [open, busy, onCancel]);

  if (!open) return null;

  const confirmBtnClass = tone === "alert" ? "btn btn-danger-soft btn-compact" : "btn btn-primary btn-compact";

  return createPortal(
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget && !busy) {
          onCancel?.();
        }
      }}
    >
      <div
        className="modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={message ? messageId : undefined}
      >
        <div className="modal-header">
          <h3 id={titleId} className="card-title">
            {title}
          </h3>
          <button
            type="button"
            className="icon-close-btn"
            onClick={onCancel}
            disabled={busy}
            aria-label="Close dialog"
          >
            <IconX size={16} />
          </button>
        </div>

        {message && (
          <p id={messageId} className="modal-body">
            {message}
          </p>
        )}

        <div className="modal-actions">
          <button
            ref={cancelBtnRef}
            type="button"
            className="btn btn-secondary btn-compact"
            onClick={onCancel}
            disabled={busy}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            className={confirmBtnClass}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? "Please wait..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export function NotificationsPanel({
  notifications = [],
  onMarkRead,
  onMarkAllRead,
  emptyText = "No updates right now.",
}) {
  const unreadCount = notifications.filter((item) => !item.read).length;

  return (
    <section className="panel-tight">
      {notifications.length > 0 && (
        <div className="notif-header-bar">
          <p className="field-note tabular" style={{ fontWeight: 550 }}>
            {unreadCount > 0
              ? `${unreadCount} unread update${unreadCount === 1 ? "" : "s"}`
              : "All caught up"}
          </p>
          {unreadCount > 0 && onMarkAllRead && (
            <button
              type="button"
              className="btn-ghost-sm"
              onClick={onMarkAllRead}
            >
              <IconCheckAll size={15} />
              <span>Mark all read</span>
            </button>
          )}
        </div>
      )}

      {notifications.length === 0 ? (
        <div className="empty-state">{emptyText}</div>
      ) : (
        notifications.map((item) => {
          const severity = item.severity || "info";
          const badgeCls =
            severity === "urgent"
              ? "badge-alert"
              : severity === "warning"
                ? "badge-warn"
                : severity === "success"
                  ? "badge-ok"
                  : "badge-blue";

          return (
            <div key={item.id} className={`notif-item ${item.read ? "" : "unread"}`}>
              {!item.read && (
                <span
                  className={`unread-dot ${severity}`}
                  aria-label="Unread"
                />
              )}
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <p className="item-title">{item.title}</p>
                  <span className={`badge ${badgeCls}`}>{severity}</span>
                </div>
                <p className="item-sub">{item.message}</p>
                <p
                  className="item-note tabular"
                  title={formatTimeShort(item.created_at)}
                >
                  {formatRelativeTime(item.created_at)}
                </p>
              </div>

              {!item.read && onMarkRead && (
                <button
                  type="button"
                  className="btn-outline-sm"
                  onClick={() => onMarkRead(item.id)}
                >
                  <IconCheck size={14} />
                  <span>Read</span>
                </button>
              )}
            </div>
          );
        })
      )}
    </section>
  );
}

export function AuthorisedPeopleSection({
  people = [],
  canManage = true,
  onAddPerson,
  onDeletePerson,
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [relation, setRelation] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState("Authorised Caregiver");
  const [error, setError] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [busy, setBusy] = useState(false);
  const [personToDelete, setPersonToDelete] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredPeople = useMemo(() => {
    if (!normalizedQuery) return people;
    return people.filter((person) => {
      const haystack = [person.name, person.relation, person.role, person.phone]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [people, normalizedQuery]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!name.trim() || !relation.trim() || !phone.trim()) {
      setError("Please fill in name, relationship, and phone number.");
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
        permissions: "Can receive help requests and coordinate care assistance.",
      });
      setName("");
      setRelation("");
      setPhone("");
      setShowForm(false);
    } catch (err) {
      setError(err?.message || "Could not add trusted person.");
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmDelete() {
    if (!personToDelete || !onDeletePerson) return;
    setDeleteBusy(true);
    setDeleteError("");
    try {
      await onDeletePerson(personToDelete.id);
      setPersonToDelete(null);
    } catch (err) {
      setDeleteError(err?.message || "Could not remove this contact.");
      setPersonToDelete(null);
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="section-header-row" style={{ marginBottom: 0 }}>
        <div>
          <h2 className="page-heading">Authorised People</h2>
          <p className="page-lead">
            Only these trusted contacts can receive requests, assign tasks, or view care updates.
          </p>
        </div>
        {canManage && !showForm && (
          <button
            type="button"
            className="btn btn-primary btn-compact"
            onClick={() => {
              setError("");
              setShowForm(true);
            }}
          >
            <IconPlus size={16} />
            <span>Add Person</span>
          </button>
        )}
      </div>

      <div className="toolbar-row">
        <div className="search-wrap">
          <span className="search-icon" aria-hidden="true">
            <IconSearch size={16} />
          </span>
          <input
            type="search"
            className="search-input"
            placeholder="Search name, relation, role, or phone..."
            aria-label="Search authorised people"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              className="search-clear"
              aria-label="Clear search"
              onClick={() => setSearchQuery("")}
            >
              <IconX size={15} />
            </button>
          )}
        </div>
        <span className="field-note tabular">
          Showing {filteredPeople.length} of {people.length}
        </span>
      </div>

      {deleteError && (
        <div className="panel-alert notice-enter" role="alert">
          <p className="alert-body">{deleteError}</p>
        </div>
      )}

      {showForm && (
        <form className="panel notice-enter" onSubmit={handleSubmit} noValidate>
          <h3 className="card-title" style={{ marginBottom: 14 }}>
            Add Trusted Person
          </h3>
          <div className="two-col even">
            <div className="form-group">
              <label className="form-label" htmlFor="ap-name">
                Full Name
              </label>
              <input
                id="ap-name"
                className="form-input"
                placeholder="e.g. Sunita Joshi"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="ap-rel">
                Relationship
              </label>
              <input
                id="ap-rel"
                className="form-input"
                placeholder="e.g. Sister or Neighbour"
                value={relation}
                onChange={(event) => setRelation(event.target.value)}
              />
            </div>
          </div>

          <div className="two-col even">
            <div className="form-group">
              <label className="form-label" htmlFor="ap-phone">
                Phone Number
              </label>
              <input
                id="ap-phone"
                className="form-input tabular"
                type="tel"
                placeholder="+91 98200 00000"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="ap-role">
                Access Role
              </label>
              <select
                id="ap-role"
                className="form-select full"
                value={role}
                onChange={(event) => setRole(event.target.value)}
              >
                <option value="Authorised Caregiver">Authorised Caregiver</option>
                <option value="Family Member (Backup)">Family Member (Backup)</option>
                <option value="Backup Helper">Backup Helper</option>
              </select>
            </div>
          </div>

          {error && (
            <div className="panel-alert" role="alert" style={{ marginBottom: 14 }}>
              <p className="alert-body">{error}</p>
            </div>
          )}

          <div className="btn-row">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setShowForm(false);
                setError("");
              }}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? "Saving..." : "Save Trusted Person"}
            </button>
          </div>
        </form>
      )}

      {filteredPeople.length === 0 ? (
        <div className="panel empty-state">
          <p style={{ margin: 0 }}>
            {normalizedQuery
              ? `No authorised people match "${searchQuery.trim()}".`
              : "No authorised people added yet."}
          </p>
          {normalizedQuery && (
            <div className="empty-state-action">
              <button
                type="button"
                className="btn-outline-sm"
                onClick={() => setSearchQuery("")}
              >
                Clear search
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="person-grid">
          {filteredPeople.map((person) => (
            <article key={person.id} className="person-card">
              <div className="person-top">
                <div className={`avatar avatar-circle ${person.primary ? "avatar-solid" : ""}`}>
                  {person.initials}
                </div>
                <div className="person-info">
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <p className="row-title">{person.name}</p>
                    {person.primary && <span className="badge badge-blue">Primary</span>}
                  </div>
                  <p className="row-meta">
                    {person.relation} · {person.role}
                  </p>
                  <p className="row-meta tabular" style={{ color: "var(--ink-900)", fontWeight: 600 }}>
                    {person.phone}
                  </p>
                </div>
              </div>

              <div className="permission-box">
                <span style={{ color: "var(--ok-ink)", flexShrink: 0, marginTop: 1 }}>
                  <IconShield size={16} />
                </span>
                <span>{person.permissions}</span>
              </div>

              <div style={{ display: "flex", gap: 8 }}>
                <a
                  href={`tel:${String(person.phone || "").replace(/\s+/g, "")}`}
                  className="btn btn-secondary btn-compact"
                  style={{ flex: 1 }}
                >
                  <IconPhone size={15} />
                  <span>Call {String(person.name || "").split(" ")[0]}</span>
                </a>

                {canManage && !person.primary && onDeletePerson && (
                  <button
                    type="button"
                    className="btn btn-danger-soft btn-compact"
                    onClick={() => {
                      setDeleteError("");
                      setPersonToDelete(person);
                    }}
                    aria-label={`Remove ${person.name}`}
                  >
                    <IconTrash size={15} />
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(personToDelete)}
        title="Remove authorised person?"
        message={
          personToDelete
            ? `${personToDelete.name} (${personToDelete.relation}) will no longer receive care requests or see updates for this circle.`
            : ""
        }
        confirmLabel="Remove person"
        cancelLabel="Keep contact"
        tone="alert"
        busy={deleteBusy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPersonToDelete(null)}
      />
    </div>
  );
}

export function MedicalSummaryCards({ medical }) {
  const med = normalizeMedical(medical);
  if (!med) return null;

  const doctorPhone = med.doctor_phone || "";
  const bloodGroup = med.blood_group || "—";
  const primaryDoctor = med.primary_doctor || "Primary Doctor";
  const clinicName = med.clinic_name || "";
  const allergies = Array.isArray(med.allergies) ? med.allergies : [];
  const conditions = Array.isArray(med.conditions) ? med.conditions : [];
  const recentVisits = Array.isArray(med.recent_visits) ? med.recent_visits : [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="two-col even">
        <section className="panel">
          <p className="section-label">Patient Snapshot</p>
          <div className="info-grid" style={{ marginBottom: 12 }}>
            <div className="stat-box">
              <p className="stat-label">Blood Group</p>
              <p className="stat-value">{bloodGroup}</p>
            </div>
            <div className="stat-box">
              <p className="stat-label">Age / Weight</p>
              <p className="stat-value tabular">
                {med.age} yrs · {med.weight}
              </p>
            </div>
          </div>
          <div
            className="stat-box"
            style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}
          >
            <div style={{ minWidth: 0 }}>
              <p className="stat-label">Primary Doctor</p>
              <p className="stat-value" style={{ fontSize: "0.98rem" }}>
                {primaryDoctor}
              </p>
              {clinicName && <p className="item-note">{clinicName}</p>}
            </div>
            {doctorPhone && (
              <a
                href={`tel:${doctorPhone.replace(/\s+/g, "")}`}
                className="btn btn-secondary btn-compact"
              >
                <IconPhone size={15} />
                <span>Call</span>
              </a>
            )}
          </div>
        </section>

        <section className="panel-alert" aria-label="Important allergies">
          <div className="alert-title-row">
            <IconAlert size={17} />
            <span>Important Allergies</span>
          </div>
          {allergies.length === 0 ? (
            <p className="alert-body">No known allergies recorded.</p>
          ) : (
            <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontWeight: 600 }}>
              {allergies.map((item) => (
                <li key={item} style={{ marginBottom: 4 }}>
                  {item}
                </li>
              ))}
            </ul>
          )}
          <p className="alert-body" style={{ marginTop: 10, fontSize: "0.84rem" }}>
            Always share this alert with doctors, clinics, or pharmacies before any new medicine is given.
          </p>
        </section>
      </div>

      <div className="two-col even">
        <section className="panel-tight">
          <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--border)" }}>
            <p className="section-label" style={{ margin: 0 }}>
              Health Conditions
            </p>
          </div>
          {conditions.length === 0 ? (
            <div className="empty-state">No conditions recorded.</div>
          ) : (
            conditions.map((cond) => (
              <div key={cond.name} className="list-item">
                <div className="item-header">
                  <p className="item-title">{cond.name}</p>
                  {cond.since && <span className="badge badge-ok tabular">Since {cond.since}</span>}
                </div>
                {cond.note && <p className="item-sub">{cond.note}</p>}
              </div>
            ))
          )}
        </section>

        <section className="panel-tight">
          <div style={{ padding: "14px 18px", borderBottom: "1px solid var(--border)" }}>
            <p className="section-label" style={{ margin: 0 }}>
              Recent Visits
            </p>
          </div>
          {recentVisits.length === 0 ? (
            <div className="empty-state">No recent visits recorded.</div>
          ) : (
            recentVisits.map((visit) => (
              <div key={`${visit.date}-${visit.place}`} className="list-item">
                <div className="item-header">
                  <p className="item-title">{visit.place}</p>
                  {visit.date && <span className="badge badge-blue tabular">{visit.date}</span>}
                </div>
                {visit.summary && <p className="item-sub">{visit.summary}</p>}
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
}
