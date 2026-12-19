import { useMemo, useState } from "react";
import {
  IconCalendar,
  IconClipboard,
  IconMedical,
  IconPeople,
  IconPill,
  IconSearch,
  IconX,
} from "./Icons";
import { normalizeMedical, normalizeRequest, REQUEST_STATUS_META } from "../utils/format";

const CATEGORIES = [
  { id: "all", label: "All" },
  { id: "medications", label: "Medications" },
  { id: "appointments", label: "Appointments" },
  { id: "medical", label: "Medical History" },
  { id: "requests", label: "Care Requests" },
  { id: "people", label: "Caregivers & People" },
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

    // Respect user permissions: caregivers only see authorised helpers/caregivers, not full family permission notes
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
    <div className="stack">
      <div className="page-head">
        <div>
          <p className="section-label">Care Search</p>
          <h1 className="page-heading">Search Care Circle</h1>
          <p className="page-lead">
            Find medicines, doctor appointments, allergies, care requests, and trusted people.
          </p>
        </div>
      </div>

      <div className="panel stack-sm">
        <div className="search-wrap" style={{ maxWidth: "100%" }}>
          <IconSearch size={18} />
          <input
            type="search"
            className="search-input"
            style={{ minHeight: 48, fontSize: "1rem" }}
            placeholder="Search medicines, doctors, allergies, requests..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search Care Circle records"
          />
          {query && (
            <button
              type="button"
              className="search-clear"
              aria-label="Clear search"
              onClick={() => setQuery("")}
            >
              <IconX size={15} />
            </button>
          )}
        </div>

        <div className="filter-pills" role="tablist" aria-label="Filter search by category">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`filter-pill ${category === cat.id ? "active" : ""}`}
              onClick={() => setCategory(cat.id)}
            >
              {cat.label}
            </button>
          ))}
        </div>
        <p className="field-note tabular">
          Showing {totalCount} matching record{totalCount === 1 ? "" : "s"}
        </p>
      </div>

      {totalCount === 0 ? (
        <div className="panel empty-state">
          <p>No matching records found for &ldquo;{query}&rdquo;.</p>
          <button
            type="button"
            className="btn-outline-sm empty-state-action"
            onClick={() => {
              setQuery("");
              setCategory("all");
            }}
          >
            Clear search &amp; filters
          </button>
        </div>
      ) : (
        <div className="stack">
          {results.medHits.length > 0 && (
            <section className="panel stack-sm">
              <div className="row-between">
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <IconPill size={17} />
                  <h2 className="panel-title">Medications ({results.medHits.length})</h2>
                </div>
                <button type="button" className="btn-ghost-sm" onClick={() => onNavigate("medications")}>
                  Open Care / Medication
                </button>
              </div>
              {results.medHits.map((m) => (
                <div key={m.id} className="row-card">
                  <div className="row-between">
                    <div>
                      <p className="row-title">{m.name}</p>
                      <p className="row-meta">
                        {m.schedule_time} · {m.schedule_label} · {m.dosage}
                      </p>
                    </div>
                    <span className={`badge ${m.today_status === "taken" ? "badge-ok" : "badge-warn"}`}>
                      {m.today_status}
                    </span>
                  </div>
                </div>
              ))}
            </section>
          )}

          {results.apptHits.length > 0 && (
            <section className="panel stack-sm">
              <div className="row-between">
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <IconCalendar size={17} />
                  <h2 className="panel-title">Appointments ({results.apptHits.length})</h2>
                </div>
                <button type="button" className="btn-ghost-sm" onClick={() => onNavigate("appointments")}>
                  Open Appointments
                </button>
              </div>
              {results.apptHits.map((a) => (
                <div key={a.id} className="row-card">
                  <div className="row-between">
                    <div>
                      <p className="row-title">{a.doctor_name}</p>
                      <p className="row-meta tabular">
                        {a.appointment_date} at {a.appointment_time}
                        {a.clinic_name ? ` · ${a.clinic_name}` : ""}
                      </p>
                    </div>
                    <span className={`badge ${a.status === "upcoming" ? "badge-blue" : "badge-ok"}`}>
                      {a.status}
                    </span>
                  </div>
                </div>
              ))}
            </section>
          )}

          {results.historyHits.length > 0 && (
            <section className="panel stack-sm">
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <IconMedical size={17} />
                <h2 className="panel-title">Medical History ({results.historyHits.length})</h2>
              </div>
              {results.historyHits.map((item) => (
                <div key={item.id} className="row-card">
                  <div className="row-between">
                    <div>
                      <p className="row-title">{item.title}</p>
                      <p className="row-meta">{item.meta}</p>
                    </div>
                    <span className={`badge ${item.kind === "Allergy" ? "badge-alert" : "badge-blue"}`}>
                      {item.kind}
                    </span>
                  </div>
                </div>
              ))}
            </section>
          )}

          {results.reqHits.length > 0 && (
            <section className="panel stack-sm">
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <IconClipboard size={17} />
                <h2 className="panel-title">Care Requests ({results.reqHits.length})</h2>
              </div>
              {results.reqHits.map((r) => {
                const meta = REQUEST_STATUS_META[r.status] || { label: r.status, cls: "badge-blue" };
                return (
                  <div key={r.id} className="row-card">
                    <div className="row-between">
                      <div>
                        <p className="row-title">{r.title}</p>
                        <p className="row-meta">
                          {r.category} · {r.destination} · {r.preferred_time}
                        </p>
                      </div>
                      <span className={`badge ${meta.cls}`}>{meta.label}</span>
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {results.peopleHits.length > 0 && (
            <section className="panel stack-sm">
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <IconPeople size={17} />
                <h2 className="panel-title">Caregivers &amp; Trusted People ({results.peopleHits.length})</h2>
              </div>
              {results.peopleHits.map((p) => (
                <div key={p.id} className="row-card">
                  <div className="row-between">
                    <div>
                      <p className="row-title">{p.name}</p>
                      <p className="row-meta">
                        {p.relation} · {p.role} · {p.phone}
                      </p>
                    </div>
                    {p.primary && <span className="badge badge-blue">Primary</span>}
                  </div>
                </div>
              ))}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
