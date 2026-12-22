import { useMemo, useState } from "react";
import {
  IconActivity,
  IconAlert,
  IconBell,
  IconCalendar,
  IconCheck,
  IconClipboard,
  IconHeart,
  IconPill,
  IconSearch,
} from "../ui/Icons";
import {
  ActivityTimeline,
  AuthorisedPeopleSection,
  KpiCard,
  MedicalSummaryCards,
  NotificationsPanel,
} from "../ui/shared";
import PharmacyOrderList from "../pharmacy/PharmacyOrderList";
import { REQUEST_STATUS_META, formatRelativeTime, getTimeGreeting } from "../../utils/format";

export default function CaregiverDashboardView({
  user,
  section = "dashboard", // "dashboard" | "members" | "activities" | "alerts"
  medical,
  profiles = [],
  medications = [],
  appointments = [],
  requests = [],
  authorisedPeople = [],
  checkIns = [],
  notifications = [],
  pharmacies = [],
  pharmacyOrders = [],
  updatingOrderId = null,
  pharmacyOrderErrors = {},
  onTabChange,
  onOpenMedications,
  onOpenAppointments,
  onAssignCaregiver,
  onCaregiverAction,
  onEscalateRequest,
  onRunEscalationCheck,
  onCheckMissedMedications,
  onCheckAppointmentReminders,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onAddAuthorisedPerson,
  onDeleteAuthorisedPerson,
  onAdvancePharmacyOrder,
}) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [busyReqId, setBusyReqId] = useState(null);
  const [assignMap, setAssignMap] = useState({});
  const [actionNotice, setActionNotice] = useState("");
  const [actionError, setActionError] = useState("");

  const seniorProfiles = useMemo(() => {
    const seniors = profiles.filter((p) => p.role === "older_adult");
    if (seniors.length > 0) return seniors;
    if (medical?.patient_name) {
      return [
        {
          id: medical.patient_id || "older_adult",
          name: medical.patient_name,
          initials: medical.patient_name.slice(0, 2).toUpperCase(),
          subtitle: `${medical.age ? `Age ${medical.age} · ` : ""}${medical.primary_doctor || "Care Circle Senior"}`,
          phone: "",
        },
      ];
    }
    return [];
  }, [profiles, medical]);

  const takenCount = medications.filter((m) => m.today_status === "taken").length;
  const missedCount = medications.filter((m) => m.today_status === "missed").length;
  const adherencePct =
    medications.length > 0 ? Math.round((takenCount / medications.length) * 100) : 100;
  const upcomingAppts = appointments.filter((a) => a.status === "upcoming");
  const escalatedRequests = requests.filter((r) => r.status === "escalated");
  const activeRequests = requests.filter((r) => r.status !== "completed");
  const unreadAlerts = notifications.filter((n) => !n.read).length;
  const latestCheckIn = checkIns[0] || null;

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((req) => {
      if (statusFilter !== "all" && req.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (req.title || req.details || req.description || "").toLowerCase().includes(q) ||
        (req.category || "").toLowerCase().includes(q) ||
        (req.assigned_to || "").toLowerCase().includes(q)
      );
    });
  }, [requests, search, statusFilter]);

  async function runAction(fn, successMsg) {
    setActionError("");
    setActionNotice("");
    try {
      await fn();
      if (successMsg) setActionNotice(successMsg);
    } catch (err) {
      setActionError(err?.message || "Action failed. Please try again.");
    } finally {
      setBusyReqId(null);
    }
  }

  /* ============================================================
     MEMBERS TAB
     ============================================================ */
  if (section === "members") {
    return (
      <div className="cc-stack view-enter">
        <section className="cc-card" aria-label="Connected Senior Citizen Profiles">
          <div className="cc-section-head">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <IconHeart size={19} />
              <h2 className="cc-section-title">Connected Senior Citizen Profiles</h2>
            </div>
            <span className="cc-badge cc-badge-ok">{seniorProfiles.length} Active</span>
          </div>

          {seniorProfiles.map((senior) => (
            <div key={senior.id} className="cc-card-soft" style={{ padding: 16 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <div className="cc-avatar cc-avatar-lg">{senior.initials || "SC"}</div>
                  <div>
                    <p style={{ margin: 0, fontWeight: 700, fontSize: "1.1rem" }}>{senior.name}</p>
                    <p style={{ margin: "2px 0 0", fontSize: "0.88rem", color: "var(--ink-secondary)" }}>
                      {senior.subtitle || "Primary Care Recipient"}
                    </p>
                    <p style={{ margin: "4px 0 0", fontSize: "0.84rem", color: "var(--green-primary)", fontWeight: 600 }}>
                      Adherence: {adherencePct}% today · {upcomingAppts.length} upcoming visit
                      {upcomingAppts.length === 1 ? "" : "s"}
                    </p>
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button type="button" className="cc-btn cc-btn-primary cc-btn-sm" onClick={onOpenMedications}>
                    <IconPill size={15} />
                    <span>Medicines</span>
                  </button>
                  <button type="button" className="cc-btn cc-btn-outline cc-btn-sm" onClick={onOpenAppointments}>
                    <IconCalendar size={15} />
                    <span>Appointments</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </section>

        <MedicalSummaryCards medical={medical} />

        <AuthorisedPeopleSection
          people={authorisedPeople}
          canManage={user.role !== "caregiver"}
          onAddPerson={onAddAuthorisedPerson}
          onDeletePerson={onDeleteAuthorisedPerson}
        />
      </div>
    );
  }

  /* ============================================================
     ALERTS TAB
     ============================================================ */
  if (section === "alerts") {
    return (
      <div className="cc-stack view-enter">
        <section className="cc-card-soft">
          <div className="cc-section-head" style={{ marginBottom: 8 }}>
            <div>
              <h2 className="font-serif" style={{ margin: 0, fontSize: "1.45rem" }}>
                Routine &amp; Emergency Alerts
              </h2>
              <p style={{ margin: "4px 0 0", color: "var(--ink-secondary)" }}>
                Monitor missed medications, upcoming visit reminders, and SOS escalations.
              </p>
            </div>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12 }}>
            <button
              type="button"
              className="cc-btn cc-btn-primary cc-btn-sm"
              onClick={() =>
                runAction(async () => {
                  const res = await onCheckMissedMedications();
                  const count = Array.isArray(res) ? res.length : 0;
                  setActionNotice(
                    count > 0
                      ? `Found ${count} missed medication(s) and created caregiver alerts.`
                      : "No missed critical medications detected."
                  );
                })
              }
            >
              <IconPill size={15} />
              <span>Check Missed Medicines</span>
            </button>
            <button
              type="button"
              className="cc-btn cc-btn-secondary cc-btn-sm"
              onClick={() =>
                runAction(async () => {
                  const res = await onCheckAppointmentReminders();
                  const count = Array.isArray(res) ? res.length : 0;
                  setActionNotice(
                    count > 0
                      ? `Triggered ${count} appointment reminder(s).`
                      : "Appointment reminders are up to date."
                  );
                })
              }
            >
              <IconCalendar size={15} />
              <span>Check Visit Reminders</span>
            </button>
            <button
              type="button"
              className="cc-btn cc-btn-outline cc-btn-sm"
              onClick={() =>
                runAction(async () => {
                  const res = await onRunEscalationCheck(0);
                  const count = Array.isArray(res) ? res.length : 0;
                  setActionNotice(
                    count > 0
                      ? `Escalated ${count} overdue request(s) to family.`
                      : "No overdue requests needed escalation."
                  );
                })
              }
            >
              <IconBell size={15} />
              <span>Run Escalation Check</span>
            </button>
          </div>
        </section>

        {actionNotice && (
          <div className="cc-notice cc-notice-ok" role="status">
            <IconCheck size={18} />
            <span>{actionNotice}</span>
          </div>
        )}
        {actionError && (
          <div className="cc-notice cc-notice-danger" role="alert">
            <IconAlert size={18} />
            <span>{actionError}</span>
          </div>
        )}

        {escalatedRequests.length > 0 && (
          <section className="cc-sos-card" style={{ textAlign: "left" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
              <IconAlert size={20} />
              <h3 className="cc-section-title" style={{ color: "var(--emergency-dark)" }}>
                Active Emergency / Escalated Requests ({escalatedRequests.length})
              </h3>
            </div>
            <div className="cc-stack">
              {escalatedRequests.map((req) => (
                <div key={req.id} className="cc-card" style={{ padding: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
                    <div>
                      <p style={{ margin: 0, fontWeight: 700 }}>{req.title || req.details || req.description}</p>
                      <p style={{ margin: "2px 0 0", fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
                        Escalated to: {req.escalated_to || "Family"} · {formatRelativeTime(req.updated_at)}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="cc-btn cc-btn-primary cc-btn-sm"
                      disabled={busyReqId === req.id}
                      onClick={() => {
                        setBusyReqId(req.id);
                        const actorRole = user.role === "family" ? "family" : "caregiver";
                        if (req.status === "accepted") {
                          runAction(
                            () =>
                              onCaregiverAction(req.id, {
                                action: "complete",
                                actor_name: user.name,
                                actor_role: actorRole,
                                note: `Resolved by ${user.name}`,
                              }),
                            "Marked escalated request as resolved."
                          );
                        } else {
                          runAction(
                            () =>
                              onCaregiverAction(req.id, {
                                action: "accept",
                                actor_name: user.name,
                                actor_role: actorRole,
                                note: `Picked up by ${user.name}`,
                              }),
                            "Escalated request accepted. Mark completed once resolved."
                          );
                        }
                      }}
                    >
                      <IconCheck size={15} />
                      <span>{req.status === "accepted" ? "Resolve" : "Accept"}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <NotificationsPanel
          notifications={notifications}
          onMarkRead={onMarkNotificationRead}
          onMarkAllRead={onMarkAllNotificationsRead}
          title="All Caregiver & Family Alerts"
        />
      </div>
    );
  }

  /* ============================================================
     ACTIVITIES TAB
     ============================================================ */
  if (section === "activities") {
    return (
      <div className="cc-stack view-enter">
        <section className="cc-card-soft">
          <div className="cc-section-head" style={{ marginBottom: 6 }}>
            <div>
              <h2 className="font-serif" style={{ margin: 0, fontSize: "1.45rem" }}>
                Care Activities &amp; Tasks
              </h2>
              <p style={{ margin: "4px 0 0", color: "var(--ink-secondary)" }}>
                Coordinate care requests, assign caregivers, and manage daily routines.
              </p>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="cc-btn cc-btn-secondary cc-btn-sm" onClick={onOpenMedications}>
                <IconPill size={15} />
                <span>Manage Medicines</span>
              </button>
              <button type="button" className="cc-btn cc-btn-outline cc-btn-sm" onClick={onOpenAppointments}>
                <IconCalendar size={15} />
                <span>Appointments</span>
              </button>
            </div>
          </div>
        </section>

        {actionNotice && (
          <div className="cc-notice cc-notice-ok" role="status">
            <IconCheck size={18} />
            <span>{actionNotice}</span>
          </div>
        )}
        {actionError && (
          <div className="cc-notice cc-notice-danger" role="alert">
            <IconAlert size={18} />
            <span>{actionError}</span>
          </div>
        )}

        {/* Filter & Search Care Requests */}
        <section className="cc-card">
          <div className="cc-section-head">
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <IconClipboard size={19} />
              <h3 className="cc-section-title">Care Requests &amp; Assignments</h3>
            </div>
          </div>

          <div style={{ position: "relative", marginBottom: 12 }}>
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
              placeholder="Search requests by description, category, or caregiver..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="cc-pills" style={{ marginBottom: 16 }}>
            {[
              { id: "all", label: "All" },
              { id: "pending", label: "Waiting" },
              { id: "assigned", label: "Assigned" },
              { id: "accepted", label: "In Progress" },
              { id: "escalated", label: "Escalated" },
              { id: "completed", label: "Completed" },
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                className={`cc-pill ${statusFilter === pill.id ? "active" : ""}`}
                onClick={() => setStatusFilter(pill.id)}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {filteredRequests.length === 0 ? (
            <p style={{ margin: 0, color: "var(--ink-muted)" }}>No matching care requests.</p>
          ) : (
            <div className="cc-stack">
              {filteredRequests.map((req) => {
                const meta = REQUEST_STATUS_META[req.status] || REQUEST_STATUS_META.pending;
                const selectedPerson = assignMap[req.id] || authorisedPeople[0]?.id || "";
                return (
                  <div key={req.id} className="cc-card-warm" style={{ padding: 16 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <span style={{ fontWeight: 700 }}>{req.category || "Care Request"}</span>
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
                          {req.urgency && <span className="cc-badge cc-badge-neutral">{req.urgency}</span>}
                        </div>
                        <p style={{ margin: "6px 0 0", fontSize: "0.96rem" }}>{req.title || req.details || req.description}</p>
                        <p style={{ margin: "4px 0 0", fontSize: "0.84rem", color: "var(--ink-secondary)" }}>
                          Assigned to: {req.assigned_to || "Not assigned yet"} · {formatRelativeTime(req.created_at)}
                        </p>
                      </div>
                    </div>

                    {req.status !== "completed" && (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 12, alignItems: "center" }}>
                        {authorisedPeople.length > 0 && (
                          <>
                            <select
                              className="cc-select"
                              style={{ width: "auto", minHeight: 40, padding: "6px 12px" }}
                              value={selectedPerson}
                              onChange={(e) => setAssignMap((m) => ({ ...m, [req.id]: e.target.value }))}
                              aria-label="Choose caregiver"
                            >
                              {authorisedPeople.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name} ({p.relation})
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              className="cc-btn cc-btn-secondary cc-btn-sm"
                              disabled={busyReqId === req.id || !selectedPerson}
                              onClick={() => {
                                setBusyReqId(req.id);
                                runAction(
                                  () => onAssignCaregiver(req.id, selectedPerson),
                                  "Caregiver assigned."
                                );
                              }}
                            >
                              Assign
                            </button>
                          </>
                        )}

                        {req.status !== "accepted" && (
                          <button
                            type="button"
                            className="cc-btn cc-btn-primary cc-btn-sm"
                            disabled={busyReqId === req.id}
                            onClick={() => {
                              setBusyReqId(req.id);
                              runAction(
                                () =>
                                  onCaregiverAction(req.id, {
                                    action: "accept",
                                    actor_name: user.name,
                                    actor_role: user.role === "family" ? "family" : "caregiver",
                                    note: `Accepted by ${user.name}`,
                                  }),
                                "Task accepted."
                              );
                            }}
                          >
                            Accept
                          </button>
                        )}

                        {req.status === "accepted" && (
                          <button
                            type="button"
                            className="cc-btn cc-btn-primary cc-btn-sm"
                            disabled={busyReqId === req.id}
                            onClick={() => {
                              setBusyReqId(req.id);
                              runAction(
                                () =>
                                  onCaregiverAction(req.id, {
                                    action: "complete",
                                    actor_name: user.name,
                                    actor_role: user.role === "family" ? "family" : "caregiver",
                                    note: `Completed by ${user.name}`,
                                  }),
                                "Task marked completed."
                              );
                            }}
                          >
                            <IconCheck size={14} />
                            <span>Complete</span>
                          </button>
                        )}

                        {req.status === "assigned" && (
                          <button
                            type="button"
                            className="cc-btn cc-btn-outline cc-btn-sm"
                            disabled={busyReqId === req.id}
                            onClick={() => {
                              setBusyReqId(req.id);
                              runAction(
                                () =>
                                  onCaregiverAction(req.id, {
                                    action: "reject",
                                    actor_name: user.name,
                                    actor_role: user.role === "family" ? "family" : "caregiver",
                                    note: `Declined by ${user.name}`,
                                  }),
                                "Task declined."
                              );
                            }}
                          >
                            Decline
                          </button>
                        )}

                        {req.status !== "escalated" && (
                          <button
                            type="button"
                            className="cc-btn cc-btn-outline cc-btn-sm"
                            disabled={busyReqId === req.id}
                            onClick={() => {
                              setBusyReqId(req.id);
                              runAction(
                                () => onEscalateRequest(req.id, `Escalated by ${user.name}`),
                                "Request escalated to family."
                              );
                            }}
                          >
                            Escalate
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Check-in History */}
        <section className="cc-card" aria-label="Check-in history">
          <div className="cc-section-head">
            <h3 className="cc-section-title">Senior Check-In History</h3>
          </div>
          {checkIns.length === 0 ? (
            <p style={{ margin: 0, color: "var(--ink-muted)" }}>No check-ins recorded yet.</p>
          ) : (
            <div>
              {checkIns.slice(0, 6).map((c) => (
                <div key={c.id} className="cc-list-row">
                  <div>
                    <p style={{ margin: 0, fontWeight: 600 }}>
                      {(c.state || c.status) === "fine" ? "Feeling Fine" : "Requested Check-In"}
                    </p>
                    <p style={{ margin: 0, fontSize: "0.84rem", color: "var(--ink-secondary)" }}>
                      {c.note || "Daily check-in"}
                    </p>
                  </div>
                  <span style={{ fontSize: "0.78rem", color: "var(--ink-muted)" }}>
                    {formatRelativeTime(c.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Pharmacy Pickups */}
        {pharmacyOrders.length > 0 && (
          <section className="cc-card">
            <PharmacyOrderList
              orders={pharmacyOrders}
              pharmacies={pharmacies}
              updatingOrderId={updatingOrderId}
              orderErrors={pharmacyOrderErrors}
              onAdvanceOrder={onAdvancePharmacyOrder}
            />
          </section>
        )}
      </div>
    );
  }

  /* ============================================================
     DASHBOARD TAB (Default Caregiver Mode Home)
     ============================================================ */
  return (
    <div className="cc-stack view-enter">
      {/* Forest-Green Caregiver Hero */}
      <section className="cc-hero-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 14, flexWrap: "wrap" }}>
          <div>
            <span className="cc-hero-meta" style={{ marginBottom: 10 }}>
              <IconActivity size={14} />
              <span>Caregiver Coordination</span>
            </span>
            <h2 className="font-serif" style={{ margin: "6px 0 4px", fontSize: "1.7rem" }}>
              {getTimeGreeting()}, {user.name.split(" ")[0]}
            </h2>
            <p className="cc-hero-sub">
              Monitoring {medical?.patient_name || "Senior Citizen"} · {adherencePct}% medication adherence today
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="cc-btn cc-btn-secondary cc-btn-sm"
              onClick={onOpenMedications}
            >
              <IconPill size={15} />
              <span>Medicines</span>
            </button>
            <button
              type="button"
              className="cc-btn cc-btn-secondary cc-btn-sm"
              onClick={onOpenAppointments}
            >
              <IconCalendar size={15} />
              <span>Appointments</span>
            </button>
          </div>
        </div>
      </section>

      {/* Emergency / Escalation Alert Banner */}
      {(escalatedRequests.length > 0 || missedCount > 0) && (
        <div className="cc-notice cc-notice-danger" role="alert">
          <IconAlert size={20} />
          <div style={{ flex: 1 }}>
            <p style={{ margin: 0, fontWeight: 700 }}>
              Attention needed: {escalatedRequests.length} escalated alert(s) · {missedCount} missed medicine(s)
            </p>
            <p style={{ margin: "2px 0 0", fontSize: "0.88rem" }}>
              Open the Alerts tab to review and resolve urgent notifications.
            </p>
          </div>
          <button
            type="button"
            className="cc-btn cc-btn-emergency cc-btn-sm"
            onClick={() => onTabChange("alerts")}
          >
            View Alerts
          </button>
        </div>
      )}

      {/* Easy-to-Scan KPIs */}
      <div className="cc-grid-kpi">
        <KpiCard
          label="Medication Adherence"
          value={`${adherencePct}%`}
          hint={`${takenCount}/${medications.length} taken today`}
          tone="green"
          onClick={onOpenMedications}
        />
        <KpiCard
          label="Active Requests"
          value={activeRequests.length}
          hint="Tap to coordinate"
          tone={activeRequests.length > 0 ? "warn" : "default"}
          onClick={() => onTabChange("activities")}
        />
        <KpiCard
          label="Unread Alerts"
          value={unreadAlerts}
          hint={escalatedRequests.length > 0 ? `${escalatedRequests.length} escalated` : "Routine alerts"}
          tone={escalatedRequests.length > 0 ? "alert" : "default"}
          onClick={() => onTabChange("alerts")}
        />
        <KpiCard
          label="Upcoming Visits"
          value={upcomingAppts.length}
          hint="Doctor schedule"
          onClick={onOpenAppointments}
        />
      </div>

      {/* Connected Senior Overview + Latest Check-In */}
      <div className="cc-grid-2">
        <section className="cc-card">
          <div className="cc-section-head">
            <h3 className="cc-section-title">Senior Citizen Status</h3>
            <button
              type="button"
              className="cc-btn cc-btn-outline cc-btn-sm"
              onClick={() => onTabChange("members")}
            >
              Profile
            </button>
          </div>
          <p style={{ margin: 0, fontWeight: 700, fontSize: "1.05rem" }}>
            {medical?.patient_name || "Asha Deshmukh"}
          </p>
          <p style={{ margin: "4px 0 10px", fontSize: "0.9rem", color: "var(--ink-secondary)" }}>
            Latest Check-In:{" "}
            <strong>
              {latestCheckIn
                ? (latestCheckIn.state || latestCheckIn.status) === "fine"
                  ? "Feeling Fine"
                  : "Requested Check-In"
                : "No check-in today"}
            </strong>
            {latestCheckIn ? ` (${formatRelativeTime(latestCheckIn.created_at)})` : ""}
          </p>
          <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--ink-muted)" }}>
            Primary Doctor: {medical?.primary_doctor || "Not listed"}
          </p>
        </section>

        <section className="cc-card">
          <div className="cc-section-head">
            <h3 className="cc-section-title">Next Appointment</h3>
            <button
              type="button"
              className="cc-btn cc-btn-outline cc-btn-sm"
              onClick={onOpenAppointments}
            >
              All Visits
            </button>
          </div>
          {upcomingAppts[0] ? (
            <div>
              <p style={{ margin: 0, fontWeight: 700 }}>{upcomingAppts[0].doctor_name}</p>
              <p style={{ margin: "4px 0 0", fontSize: "0.9rem", color: "var(--ink-secondary)" }}>
                {upcomingAppts[0].appointment_date} at {upcomingAppts[0].appointment_time}
              </p>
              {upcomingAppts[0].clinic_name && (
                <p style={{ margin: "2px 0 0", fontSize: "0.86rem", color: "var(--ink-muted)" }}>
                  {upcomingAppts[0].clinic_name}
                </p>
              )}
            </div>
          ) : (
            <p style={{ margin: 0, color: "var(--ink-muted)" }}>No upcoming appointments scheduled.</p>
          )}
        </section>
      </div>

      {/* Recent Alerts & Activity */}
      <NotificationsPanel
        notifications={notifications}
        onMarkRead={onMarkNotificationRead}
        onMarkAllRead={onMarkAllNotificationsRead}
        title="Recent Missed Routine & Care Alerts"
      />

      <ActivityTimeline
        requests={requests}
        checkIns={checkIns}
        pharmacyOrders={pharmacyOrders}
        limit={6}
      />
    </div>
  );
}
