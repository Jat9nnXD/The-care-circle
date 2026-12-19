import { useState } from "react";
import {
  IconAlert,
  IconBell,
  IconCheck,
  IconClock,
  IconPeople,
} from "./Icons";
import PharmacyOrderList from "./PharmacyOrderList";
import {
  AuthorisedPeopleSection,
  MedicalSummaryCards,
  NotificationsPanel,
} from "./shared";
import { formatTimeShort, REQUEST_STATUS_META } from "../utils/format";

const FILTERS = ["all", "pending", "assigned", "accepted", "escalated", "completed"];

export default function FamilyView({
  user,
  activeTab,
  onTabChange,
  medical,
  requests,
  authorisedPeople,
  checkIns,
  notifications,
  pharmacies,
  pharmacyOrders,
  updatingOrderId,
  pharmacyOrderErrors,
  onAssignCaregiver,
  onEscalateRequest,
  onRunEscalationCheck,
  onMarkNotificationRead,
  onAddAuthorisedPerson,
  onDeleteAuthorisedPerson,
  onAdvancePharmacyOrder,
}) {
  const [statusFilter, setStatusFilter] = useState("all");
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [checkingEsc, setCheckingEsc] = useState(false);

  const pendingCount = requests.filter((r) => r.status === "pending").length;
  const escalatedCount = requests.filter((r) => r.status === "escalated").length;
  const activeCount = requests.filter((r) => r.status === "assigned" || r.status === "accepted").length;
  const completedCount = requests.filter((r) => r.status === "completed").length;
  const latestCheckIn = checkIns[0] || null;
  const assignablePeople = authorisedPeople.filter((p) => !p.primary);

  const filteredRequests =
    statusFilter === "all"
      ? requests
      : requests.filter((r) => r.status === statusFilter);

  async function handleAssign(requestId, personId) {
    if (!personId) return;
    setBusyId(requestId);
    setErrorMsg("");
    setFeedback("");
    try {
      await onAssignCaregiver(requestId, personId);
      setFeedback("Caregiver assigned and notified.");
    } catch (err) {
      setErrorMsg(err?.message || "Could not assign caregiver.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleEscalate(requestId) {
    setBusyId(requestId);
    setErrorMsg("");
    setFeedback("");
    try {
      await onEscalateRequest(requestId, "Escalated by family member for faster response.");
      setFeedback("Request escalated to backup contact.");
    } catch (err) {
      setErrorMsg(err?.message || "Could not escalate request.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleAutoCheck() {
    setCheckingEsc(true);
    setErrorMsg("");
    setFeedback("");
    try {
      const escalated = await onRunEscalationCheck(0);
      setFeedback(
        escalated.length > 0
          ? `Escalated ${escalated.length} unresolved request(s) to backup contact.`
          : "No unresolved pending/assigned requests needed escalation."
      );
    } catch (err) {
      setErrorMsg(err?.message || "Could not run escalation check.");
    } finally {
      setCheckingEsc(false);
    }
  }

  function renderRequestCard(req) {
    const meta = REQUEST_STATUS_META[req.status] || REQUEST_STATUS_META.pending;
    const isCompleted = req.status === "completed";
    const isBusy = busyId === req.id;

    return (
      <article key={req.id} className={`task-card ${req.status === "escalated" ? "is-escalated" : ""}`}>
        <div className="task-top">
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <p className="item-title">{req.title}</p>
              <span className={`badge ${req.urgency === "Urgent" ? "badge-alert" : req.urgency === "Important" ? "badge-warn" : "badge-blue"}`}>
                {req.urgency}
              </span>
            </div>
            <div className="task-meta tabular" style={{ marginTop: 5 }}>
              <span>{req.category}</span>
              <span>Destination: {req.destination}</span>
              <span>Time: {req.preferred_time || req.preferredTime}</span>
              <span>Assigned: {req.assigned_to || req.assignedTo}</span>
            </div>
          </div>
          <span className={`badge ${meta.cls}`}>{meta.label}</span>
        </div>

        <p className="order-status-note">{req.status_note || req.statusNote}</p>

        {!isCompleted && (
          <div className="task-actions">
            <select
              className="form-select"
              aria-label={`Assign caregiver for ${req.title}`}
              value={req.assigned_person_id || ""}
              disabled={isBusy}
              onChange={(e) => handleAssign(req.id, e.target.value)}
            >
              <option value="">Assign caregiver...</option>
              {assignablePeople.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.relation})
                </option>
              ))}
            </select>

            {req.status !== "escalated" && (
              <button
                type="button"
                className="btn btn-danger-soft btn-compact"
                disabled={isBusy}
                onClick={() => handleEscalate(req.id)}
              >
                <IconAlert size={15} />
                <span>Escalate</span>
              </button>
            )}
          </div>
        )}
      </article>
    );
  }

  /* ================= OVERVIEW TAB ================= */
  if (activeTab === "overview") {
    return (
      <>
        <div className="section-header-row">
          <div>
            <h1 className="page-heading">Family Coordination</h1>
            <p className="page-lead">
              Monitoring care for <strong>Asha Mehta</strong> · Logged in as {user.name}.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-compact"
            disabled={checkingEsc}
            onClick={handleAutoCheck}
          >
            <IconAlert size={15} />
            <span>{checkingEsc ? "Checking..." : "Run Escalation Check (Demo)"}</span>
          </button>
        </div>

        {feedback && (
          <div className="panel-ok notice-enter" role="status">
            <p className="alert-body">{feedback}</p>
          </div>
        )}
        {errorMsg && (
          <div className="panel-alert notice-enter" role="alert">
            <p className="alert-body">{errorMsg}</p>
          </div>
        )}

        <section className="kpi-grid">
          <div className={`kpi-card ${pendingCount > 0 ? "is-warn" : ""}`}>
            <div className="kpi-top">
              <span>Needs Assignment</span>
              <IconClock size={16} />
            </div>
            <p className="kpi-value tabular">{pendingCount}</p>
            <p className="kpi-foot">Pending incoming requests</p>
          </div>

          <div className={`kpi-card ${escalatedCount > 0 ? "is-alert" : ""}`}>
            <div className="kpi-top">
              <span>Escalated Alerts</span>
              <IconAlert size={16} />
            </div>
            <p className="kpi-value tabular">{escalatedCount}</p>
            <p className="kpi-foot">Sent to backup contact</p>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span>Active / Assigned</span>
              <IconPeople size={16} />
            </div>
            <p className="kpi-value tabular">{activeCount}</p>
            <p className="kpi-foot">{completedCount} completed</p>
          </div>

          <div className={`kpi-card ${latestCheckIn?.state === "fine" ? "is-ok" : latestCheckIn?.state === "need_check" ? "is-warn" : ""}`}>
            <div className="kpi-top">
              <span>Asha’s Check-In</span>
              <IconCheck size={16} />
            </div>
            <p className="kpi-value small-text">
              {latestCheckIn ? (latestCheckIn.state === "fine" ? "Doing fine" : "Needs check") : "Awaiting"}
            </p>
            <p className="kpi-foot">
              {latestCheckIn ? formatTimeShort(latestCheckIn.created_at) : "No check-in today"}
            </p>
          </div>
        </section>

        <div className="two-col">
          <section>
            <div className="section-header-row">
              <p className="section-label">Action Queue ({requests.filter((r) => r.status !== "completed").length})</p>
              <button type="button" className="btn-ghost-sm" onClick={() => onTabChange("requests")}>
                Manage all
              </button>
            </div>
            <div className="task-list">
              {requests.filter((r) => r.status !== "completed").length === 0 ? (
                <div className="panel empty-state">All requests are completed!</div>
              ) : (
                requests.filter((r) => r.status !== "completed").map(renderRequestCard)
              )}
            </div>
          </section>

          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <section>
              <div className="section-header-row">
                <p className="section-label" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <IconBell size={14} />
                  Recent Alerts
                </p>
                <button type="button" className="btn-ghost-sm" onClick={() => onTabChange("alerts")}>
                  View all
                </button>
              </div>
              <NotificationsPanel
                notifications={notifications.slice(0, 5)}
                onMarkRead={onMarkNotificationRead}
                emptyText="No family alerts yet."
              />
            </section>

            <section>
              <p className="section-label">Latest Daily Check-Ins</p>
              <div className="panel-tight">
                {checkIns.length === 0 ? (
                  <div className="empty-state">Asha hasn’t tapped Daily Check-In yet today.</div>
                ) : (
                  checkIns.slice(0, 4).map((chk) => (
                    <div key={chk.id} className="list-item">
                      <div className="item-header">
                        <p className="item-title">{chk.patient_name}</p>
                        <span className={`badge ${chk.state === "fine" ? "badge-ok" : "badge-warn"}`}>
                          {chk.state === "fine" ? "Fine" : "Needs Check"}
                        </span>
                      </div>
                      <p className="item-sub">{chk.note}</p>
                      <p className="item-note tabular">{formatTimeShort(chk.created_at)}</p>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      </>
    );
  }

  /* ================= REQUESTS TAB ================= */
  if (activeTab === "requests") {
    return (
      <>
        <div className="section-header-row">
          <div>
            <h1 className="page-heading">All Care Requests</h1>
            <p className="page-lead">Assign caregivers, track live status, and escalate urgent pending tasks.</p>
          </div>
          <button
            type="button"
            className="btn btn-secondary btn-compact"
            disabled={checkingEsc}
            onClick={handleAutoCheck}
          >
            <IconAlert size={15} />
            <span>{checkingEsc ? "Checking..." : "Run Escalation Check"}</span>
          </button>
        </div>

        {feedback && <div className="panel-ok notice-enter"><p className="alert-body">{feedback}</p></div>}
        {errorMsg && <div className="panel-alert notice-enter"><p className="alert-body">{errorMsg}</p></div>}

        <div className="filter-bar" role="tablist" aria-label="Filter requests by status">
          {FILTERS.map((key) => (
            <button
              key={key}
              type="button"
              className={`filter-pill ${statusFilter === key ? "active" : ""}`}
              onClick={() => setStatusFilter(key)}
            >
              {key === "all" ? `All (${requests.length})` : key[0].toUpperCase() + key.slice(1)}
            </button>
          ))}
        </div>

        <div className="task-list">
          {filteredRequests.length === 0 ? (
            <div className="panel empty-state">No requests match this filter.</div>
          ) : (
            filteredRequests.map(renderRequestCard)
          )}
        </div>
      </>
    );
  }

  /* ================= ALERTS & CHECK-INS TAB ================= */
  if (activeTab === "alerts") {
    return (
      <>
        <div>
          <h1 className="page-heading">Alerts & Daily Check-Ins</h1>
          <p className="page-lead">Escalations, request updates, and check-in history from Asha.</p>
        </div>

        <div className="two-col">
          <section>
            <p className="section-label">Notifications ({notifications.length})</p>
            <NotificationsPanel
              notifications={notifications}
              onMarkRead={onMarkNotificationRead}
              emptyText="No notifications yet."
            />
          </section>

          <section>
            <p className="section-label">Check-In History ({checkIns.length})</p>
            <div className="panel-tight">
              {checkIns.length === 0 ? (
                <div className="empty-state">No check-ins recorded yet.</div>
              ) : (
                checkIns.map((chk) => (
                  <div key={chk.id} className="list-item">
                    <div className="item-header">
                      <p className="item-title">{chk.patient_name}</p>
                      <span className={`badge ${chk.state === "fine" ? "badge-ok" : "badge-warn"}`}>
                        {chk.state === "fine" ? "Fine" : "Needs Check"}
                      </span>
                    </div>
                    <p className="item-sub">{chk.note}</p>
                    <p className="item-note tabular">{formatTimeShort(chk.created_at)}</p>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </>
    );
  }

  /* ================= MEDICAL & PHARMACY TAB ================= */
  if (activeTab === "medical") {
    return (
      <>
        <div>
          <h1 className="page-heading">Asha’s Medical Summary & Pharmacy</h1>
          <p className="page-lead">Quick emergency reference and live Test Pharmacy order tracking.</p>
        </div>

        <MedicalSummaryCards medical={medical} />

        <section>
          <p className="section-label">Test Pharmacy Orders ({pharmacyOrders.length})</p>
          {pharmacyOrders.length === 0 ? (
            <div className="panel empty-state">No test pharmacy orders placed yet.</div>
          ) : (
            <PharmacyOrderList
              orders={pharmacyOrders}
              pharmacies={pharmacies}
              updatingOrderId={updatingOrderId}
              orderErrors={pharmacyOrderErrors}
              onAdvanceOrder={onAdvancePharmacyOrder}
            />
          )}
        </section>
      </>
    );
  }

  /* ================= AUTHORISED PEOPLE TAB ================= */
  return (
    <AuthorisedPeopleSection
      people={authorisedPeople}
      canManage
      onAddPerson={onAddAuthorisedPerson}
      onDeletePerson={onDeleteAuthorisedPerson}
    />
  );
}
