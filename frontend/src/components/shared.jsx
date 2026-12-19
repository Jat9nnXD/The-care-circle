import { useState } from "react";
import { IconAlert, IconCheck, IconPhone, IconPlus, IconShield, IconTrash } from "./Icons";
import { formatTimeShort } from "../utils/format";

export function NotificationsPanel({ notifications, onMarkRead, emptyText = "No updates right now." }) {
  return (
    <section className="panel-tight">
      {notifications.length === 0 ? (
        <div className="empty-state">{emptyText}</div>
      ) : (
        notifications.map((item) => (
          <div key={item.id} className={`notif-item ${item.read ? "" : "unread"}`}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <p className="item-title">{item.title}</p>
                <span
                  className={`badge ${
                    item.severity === "urgent"
                      ? "badge-alert"
                      : item.severity === "warning"
                        ? "badge-warn"
                        : item.severity === "success"
                          ? "badge-ok"
                          : "badge-blue"
                  }`}
                >
                  {item.severity}
                </span>
              </div>
              <p className="item-sub">{item.message}</p>
              <p className="item-note tabular">{formatTimeShort(item.created_at)}</p>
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
        ))
      )}
    </section>
  );
}

export function AuthorisedPeopleSection({
  people,
  canManage = true,
  onAddPerson,
  onDeletePerson,
}) {
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [relation, setRelation] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState("Authorised Caregiver");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="section-header-row">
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
            onClick={() => setShowForm(true)}
          >
            <IconPlus size={16} />
            <span>Add Person</span>
          </button>
        )}
      </div>

      {showForm && (
        <form className="panel notice-enter" onSubmit={handleSubmit}>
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
                onChange={(e) => setName(e.target.value)}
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
                onChange={(e) => setRelation(e.target.value)}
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
                onChange={(e) => setPhone(e.target.value)}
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
                onChange={(e) => setRole(e.target.value)}
              >
                <option value="Authorised Caregiver">Authorised Caregiver</option>
                <option value="Family Member (Backup)">Family Member (Backup)</option>
                <option value="Backup Helper">Backup Helper</option>
              </select>
            </div>
          </div>

          {error && (
            <div className="panel-alert" style={{ marginBottom: 12 }}>
              <p className="alert-body">{error}</p>
            </div>
          )}

          <div className="btn-row">
            <button type="button" className="btn btn-secondary" onClick={() => setShowForm(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? "Saving..." : "Save Trusted Person"}
            </button>
          </div>
        </form>
      )}

      <div className="person-grid">
        {people.map((person) => (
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
                <span>Call {person.name.split(" ")[0]}</span>
              </a>

              {canManage && !person.primary && onDeletePerson && (
                <button
                  type="button"
                  className="btn btn-danger-soft btn-compact"
                  onClick={() => onDeletePerson(person.id)}
                  aria-label={`Remove ${person.name}`}
                >
                  <IconTrash size={15} />
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

export function MedicalSummaryCards({ medical }) {
  if (!medical) return null;
  const doctorPhone = medical.doctor_phone || medical.doctorPhone || "";
  const bloodGroup = medical.blood_group || medical.bloodGroup || "";
  const primaryDoctor = medical.primary_doctor || medical.primaryDoctor || "";
  const clinicName = medical.clinic_name || medical.clinicName || "";
  const recentVisits = medical.recent_visits || medical.recentVisits || [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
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
                {medical.age} yrs · {medical.weight}
              </p>
            </div>
          </div>
          <div className="stat-box" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
            <div>
              <p className="stat-label">Primary Doctor</p>
              <p className="stat-value" style={{ fontSize: "0.98rem" }}>{primaryDoctor}</p>
              <p className="item-note">{clinicName}</p>
            </div>
            <a href={`tel:${doctorPhone.replace(/\s+/g, "")}`} className="btn btn-secondary btn-compact">
              <IconPhone size={15} />
              <span>Call</span>
            </a>
          </div>
        </section>

        <section className="panel-alert" aria-label="Important allergies">
          <div className="alert-title-row">
            <IconAlert size={18} />
            <span>Important Allergies</span>
          </div>
          <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontWeight: 600 }}>
            {(medical.allergies || []).map((item) => (
              <li key={item} style={{ marginBottom: 4 }}>{item}</li>
            ))}
          </ul>
          <p className="alert-body" style={{ marginTop: 10, fontSize: "0.84rem" }}>
            Always share this alert with doctors, clinics, or pharmacies before any new medicine is given.
          </p>
        </section>
      </div>

      <div className="two-col even">
        <section className="panel-tight">
          <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--border)" }}>
            <p className="section-label" style={{ margin: 0 }}>Health Conditions</p>
          </div>
          {(medical.conditions || []).map((cond) => (
            <div key={cond.name} className="list-item">
              <div className="item-header">
                <p className="item-title">{cond.name}</p>
                <span className="badge badge-ok tabular">Since {cond.since}</span>
              </div>
              <p className="item-sub">{cond.note}</p>
            </div>
          ))}
        </section>

        <section className="panel-tight">
          <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--border)" }}>
            <p className="section-label" style={{ margin: 0 }}>Recent Visits</p>
          </div>
          {recentVisits.map((visit) => (
            <div key={visit.date} className="list-item">
              <div className="item-header">
                <p className="item-title">{visit.place}</p>
                <span className="badge badge-blue tabular">{visit.date}</span>
              </div>
              <p className="item-sub">{visit.summary}</p>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}
