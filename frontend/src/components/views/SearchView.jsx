import { useMemo, useState } from "react";
import {
  IconCalendar,
  IconClipboard,
  IconMedical,
  IconPeople,
  IconPill,
  IconSearch,
  IconX,
} from "../ui/Icons";
import { normalizeMedical, normalizeRequest, REQUEST_STATUS_META } from "../../utils/format";

const CATEGORIES = [
  { id: "all", label: "All" },
  { id: "medications", label: "Medications" },
  { id: "appointments", label: "Appointments" },
  { id: "medical", label: "Medical" },
  { id: "requests", label: "Care Requests" },
  { id: "people", label: "People" },
];

export default function SearchView({
  user,
  medical,
  medications = [],
  appointments = [],
  requests = [],
  authorisedPeople = [],
  onNavigate,
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");

  const normMed = useMemo(() => normalizeMedical(medical), [medical]);
  const normReqs = useMemo(
    () => requests.map((r) => normalizeRequest(r)).filter(Boolean),
    [requests]
  );

  const q = query.trim().toLowerCase();

  const results = useMemo(() => {
    const match = (text) => !q || String(text || "").toLowerCase().includes(q);

    const medHits =
      category === "all" || category === "medications"
        ? medications.filter(
            (m) =>
              match(m.name) ||
              match(m.dosage) ||
              match(m.purpose) ||
              match(m.schedule_label) ||
              match(m.instructions)
          )
        : [];

    const apptHits =
      category === "all" || category === "appointments"
        ? appointments.filter(
            (a) =>
              match(a.doctor_name) ||
              match(a.specialty) ||
              match(a.clinic_name) ||
              match(a.details) ||
              match(a.appointment_date)
          )
        : [];

    const historyHits =
      category === "all" || category === "medical"
        ? [
            ...(normMed?.allergies || [])
              .filter((a) => match(a) || match("allergy"))
              .map((a, idx) => ({
                id: `allergy-${idx}`,
                kind: "Allergy",
                title: a,
                meta: "Verified allergy alert",
              })),
            ...(normMed?.conditions || [])
              .filter((c) => match(c.name) || match(c.note) || match(c.since))
              .map((c, idx) => ({
                id: `cond-${idx}`,
                kind: "Condition",
                title: c.name,
                meta: `Since ${c.since} · ${c.note}`,
              })),
          ]
        : [];

    const reqHits =
      category === "all" || category === "requests"
        ? normReqs.filter(
            (r) =>
              match(r.title) ||
              match(r.category) ||
              match(r.destination) ||
              match(r.assigned_to) ||
              match(r.details)
          )
        : [];

    const peopleHits =
      category === "all" || category === "people"
        ? authorisedPeople.filter((p) => {
            if (user.role === "caregiver" && p.primary) {
              return match(p.name) || match(p.relation);
            }
            return match(p.name) || match(p.relation) || match(p.role) || match(p.phone);
          })
        : [];

    return { medHits, apptHits, historyHits, reqHits, peopleHits };
  }, [q, category, medications, appointments, normMed, normReqs, authorisedPeople, user.role]);

  const totalCount =
    results.medHits.length +
    results.apptHits.length +
    results.historyHits.length +
    results.reqHits.length +
    results.peopleHits.length;

  return (
    <div className="cc-stack view-enter">
      {/* Search Header */}
      <section className="cc-card-soft">
        <h2 className="font-serif" style={{ margin: "0 0 4px", fontSize: "1.45rem" }}>
          Search Care Circle
        </h2>
        <p style={{ margin: "0 0 14px", color: "var(--ink-secondary)", fontSize: "0.94rem" }}>
          Find medicines, doctors, appointments, allergies, requests, or trusted contacts.
        </p>

        <div style={{ position: "relative" }}>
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
            <IconSearch size={18} />
          </span>
          <input
            type="search"
            className="cc-input"
            style={{ paddingLeft: 42, paddingRight: query ? 44 : 14 }}
            placeholder="Search Telmisartan, Dr. Kulkarni, allergy, Rohan..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search Care Circle records"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              style={{
                position: "absolute",
                right: 10,
                top: "50%",
                transform: "translateY(-50%)",
                width: 30,
                height: 30,
                borderRadius: "50%",
                border: "none",
                background: "var(--bg-warm-tint)",
                color: "var(--ink-secondary)",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <IconX size={15} />
            </button>
          )}
        </div>

        <div className="cc-pills" style={{ marginTop: 12 }} role="group" aria-label="Search categories">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`cc-pill ${category === cat.id ? "active" : ""}`}
              onClick={() => setCategory(cat.id)}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </section>

      <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--ink-muted)", paddingLeft: 4 }}>
        {totalCount} result{totalCount === 1 ? "" : "s"}
        {q ? ` for “${query.trim()}”` : ""}
      </p>

      {totalCount === 0 && (
        <section className="cc-card" style={{ textAlign: "center", padding: "32px 20px" }}>
          <p style={{ margin: 0, fontWeight: 700 }}>No matching records found</p>
          <p style={{ margin: "6px 0 14px", color: "var(--ink-secondary)", fontSize: "0.92rem" }}>
            Try another keyword or reset your search filters.
          </p>
          <button
            type="button"
            className="cc-btn cc-btn-secondary cc-btn-sm"
            onClick={() => {
              setQuery("");
              setCategory("all");
            }}
          >
            Reset Filters
          </button>
        </section>
      )}

      {/* Medications */}
      {results.medHits.length > 0 && (
        <section className="cc-card">
          <h3 className="cc-search-group-title">
            <IconPill size={18} />
            <span>Medications ({results.medHits.length})</span>
          </h3>
          <div className="cc-stack" style={{ gap: 10 }}>
            {results.medHits.map((med) => (
              <div key={med.id} className="cc-search-hit">
                <div style={{ minWidth: 0 }}>
                  <p style={{ margin: 0, fontWeight: 700 }}>{med.name}</p>
                  <p style={{ margin: "2px 0 0", fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
                    {med.dosage} · {med.schedule_time} {med.schedule_label ? `(${med.schedule_label})` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  className="cc-btn cc-btn-secondary cc-btn-sm"
                  onClick={() => onNavigate?.("health")}
                >
                  Open
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Appointments */}
      {results.apptHits.length > 0 && (
        <section className="cc-card">
          <h3 className="cc-search-group-title">
            <IconCalendar size={18} />
            <span>Appointments ({results.apptHits.length})</span>
          </h3>
          <div className="cc-stack" style={{ gap: 10 }}>
            {results.apptHits.map((appt) => (
              <div key={appt.id} className="cc-search-hit">
                <div style={{ minWidth: 0 }}>
                  <p style={{ margin: 0, fontWeight: 700 }}>{appt.doctor_name}</p>
                  <p style={{ margin: "2px 0 0", fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
                    {appt.appointment_date} at {appt.appointment_time}
                    {appt.clinic_name ? ` · ${appt.clinic_name}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  className="cc-btn cc-btn-secondary cc-btn-sm"
                  onClick={() => onNavigate?.("appointments")}
                >
                  View
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Medical History */}
      {results.historyHits.length > 0 && (
        <section className="cc-card">
          <h3 className="cc-search-group-title">
            <IconMedical size={18} />
            <span>Medical Summary ({results.historyHits.length})</span>
          </h3>
          <div className="cc-stack" style={{ gap: 10 }}>
            {results.historyHits.map((item) => (
              <div key={item.id} className="cc-search-hit">
                <div style={{ minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span className="cc-badge cc-badge-neutral">{item.kind}</span>
                    <p style={{ margin: 0, fontWeight: 700 }}>{item.title}</p>
                  </div>
                  <p style={{ margin: "4px 0 0", fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
                    {item.meta}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Care Requests */}
      {results.reqHits.length > 0 && (
        <section className="cc-card">
          <h3 className="cc-search-group-title">
            <IconClipboard size={18} />
            <span>Care Requests ({results.reqHits.length})</span>
          </h3>
          <div className="cc-stack" style={{ gap: 10 }}>
            {results.reqHits.map((req) => {
              const meta = REQUEST_STATUS_META[req.status] || REQUEST_STATUS_META.pending;
              return (
                <div key={req.id} className="cc-search-hit">
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <p style={{ margin: 0, fontWeight: 700 }}>{req.title || req.category}</p>
                      <span
                        className={`cc-badge ${
                          req.status === "escalated"
                            ? "cc-badge-alert"
                            : req.status === "completed"
                              ? "cc-badge-ok"
                              : "cc-badge-info"
                        }`}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <p style={{ margin: "4px 0 0", fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
                      {req.destination ? `${req.destination} · ` : ""}
                      Assigned: {req.assigned_to || "Pending"}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="cc-btn cc-btn-outline cc-btn-sm"
                    onClick={() => onNavigate?.("services")}
                  >
                    Open
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* People */}
      {results.peopleHits.length > 0 && (
        <section className="cc-card">
          <h3 className="cc-search-group-title">
            <IconPeople size={18} />
            <span>Trusted People ({results.peopleHits.length})</span>
          </h3>
          <div className="cc-stack" style={{ gap: 10 }}>
            {results.peopleHits.map((p) => (
              <div key={p.id} className="cc-search-hit">
                <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                  <div className="cc-avatar">{p.initials || p.name?.slice(0, 2).toUpperCase()}</div>
                  <div style={{ minWidth: 0 }}>
                    <p style={{ margin: 0, fontWeight: 700 }}>{p.name}</p>
                    <p style={{ margin: "2px 0 0", fontSize: "0.84rem", color: "var(--ink-secondary)" }}>
                      {p.relation} · {p.role}
                    </p>
                  </div>
                </div>
                <a
                  href={`tel:${p.phone}`}
                  className="cc-btn cc-btn-secondary cc-btn-sm"
                  style={{ textDecoration: "none" }}
                >
                  Call
                </a>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
