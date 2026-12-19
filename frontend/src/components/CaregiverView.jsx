import { useState } from "react";
import { IconAlert, IconBell, IconCheck, IconClock, IconPhone, IconX } from "./Icons";
import PharmacyOrderList from "./PharmacyOrderList";
import { NotificationsPanel } from "./shared";
import { REQUEST_STATUS_META } from "../utils/format";

export default function CaregiverView({
  user,
  activeTab,
  medical,
  requests,
  authorisedPeople,
  notifications,
  pharmacies,
  pharmacyOrders,
  updatingOrderId,
  pharmacyOrderErrors,
  onCaregiverAction,
  onMarkNotificationRead,
  onAdvancePharmacyOrder,
}) {
  const [busyId, setBusyId] = useState(null);
  const [notesById, setNotesById] = useState({});
  const [rejectingId, setRejectingId] = useState(null);
  const [feedback, setFeedback] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const primaryFamily = authorisedPeople.find((p) => p.primary);
  const doctorPhone = medical?.doctor_phone || medical?.doctorPhone || "";
  const primaryDoctor = medical?.primary_doctor || medical?.primaryDoctor || "Primary Doctor";
  const bloodGroup = medical?.blood_group || medical?.bloodGroup || "O+";

  const needsReply = requests.filter((r) => r.status === "assigned" || r.status === "pending" || r.status === "escalated");
  const inProgress = requests.filter((r) => r.status === "accepted");
  const completed = requests.filter((r) => r.status === "completed");
  const activeOrders = pharmacyOrders.filter((o) => o.status !== "delivered" && o.status !== "cancelled");

  async function runAction(req, action) {
    setBusyId(req.id);
    setErrorMsg("");
    setFeedback("");
    try {
      await onCaregiverAction(req.id, {
        action,
        actor_name: user.name,
        actor_role: "caregiver",
        note: notesById[req.id]?.trim() || undefined,
      });
      setRejectingId(null);
      setNotesById((prev) => ({ ...prev, [req.id]: "" }));
      setFeedback(
        action === "accept"
          ? `Accepted "${req.title}". Asha and family have been notified.`
          : action === "reject"
            ? `Declined "${req.title}". Family has been asked to reassign.`
            : `Marked "${req.title}" completed. Asha and family have been notified.`
      );
    } catch (err) {
      setErrorMsg(err?.message || "Could not update task.");
    } finally {
      setBusyId(null);
    }
  }

  function renderTaskCard(req) {
    const meta = REQUEST_STATUS_META[req.status] || REQUEST_STATUS_META.pending;
    const isBusy = busyId === req.id;
    const isRejecting = rejectingId === req.id;

    return (
      <article key={req.id} className={`task-card ${req.status === "escalated" ? "is-escalated" : ""}`}>
        <div className="task-top">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <p className="item-title">{req.title}</p>
              <span className={`badge ${req.urgency === "Urgent" ? "badge-alert" : req.urgency === "Important" ? "badge-warn" : "badge-blue"}`}>
                {req.urgency}
              </span>
            </div>
            <div className="task-meta tabular" style={{ marginTop: 5 }}>
              <span>{req.category}</span>
              <span>{req.destination}</span>
              <span>{req.preferred_time || req.preferredTime}</span>
              <span>Assigned: {req.assigned_to || req.assignedTo}</span>
            </div>
          </div>
          <span className={`badge ${meta.cls}`}>{meta.label}</span>
        </div>

        <p className="order-status-note">{req.status_note || req.statusNote}</p>

        {req.status !== "completed" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {(req.status === "accepted" || isRejecting) && (
              <input
                className="form-input"
                placeholder={
                  isRejecting
                    ? "Optional reason why you cannot take this task..."
                    : "Optional completion note (e.g. Dropped safely at City Hospital)..."
                }
                value={notesById[req.id] || ""}
                onChange={(e) => setNotesById((prev) => ({ ...prev, [req.id]: e.target.value }))}
              />
            )}

            <div className="task-actions">
              {(req.status === "pending" || req.status === "assigned" || req.status === "escalated") && !isRejecting && (
                <>
                  <button
                    type="button"
                    className="btn btn-primary btn-compact"
                    disabled={isBusy}
                    onClick={() => runAction(req, "accept")}
                  >
                    <IconCheck size={15} />
                    <span>{isBusy ? "Updating..." : "Accept Request"}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger-soft btn-compact"
                    disabled={isBusy}
                    onClick={() => setRejectingId(req.id)}
                  >
                    <IconX size={15} />
                    <span>Decline</span>
                  </button>
                </>
              )}

              {isRejecting && (
                <>
                  <button
                    type="button"
                    className="btn btn-danger-soft btn-compact"
                    disabled={isBusy}
                    onClick={() => runAction(req, "reject")}
                  >
                    <span>Confirm Decline</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-compact"
                    onClick={() => setRejectingId(null)}
                  >
                    <span>Cancel</span>
                  </button>
                </>
              )}

              {req.status === "accepted" && (
                <button
                  type="button"
                  className="btn btn-calm btn-compact"
                  disabled={isBusy}
                  onClick={() => runAction(req, "complete")}
                >
                  <IconCheck size={15} />
                  <span>{isBusy ? "Completing..." : "Mark Completed"}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </article>
    );
  }

  /* ================= EMERGENCY QUICK STRIP ================= */
  const quickRefStrip = (
    <section className="panel-alert" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 14 }}>
      <div>
        <div className="alert-title-row">
          <IconAlert size={17} />
          <span>On-Duty Quick Reference · Asha Mehta (Blood {bloodGroup})</span>
        </div>
        <p className="alert-body">
          Allergies: <strong>{(medical?.allergies || []).join(", ")}</strong>
        </p>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {primaryFamily && (
          <a href={`tel:${primaryFamily.phone.replace(/\s+/g, "")}`} className="btn btn-secondary btn-compact">
            <IconPhone size={15} />
            <span>Call {primaryFamily.name.split(" ")[0]}</span>
          </a>
        )}
        {doctorPhone && (
          <a href={`tel:${doctorPhone.replace(/\s+/g, "")}`} className="btn btn-secondary btn-compact">
            <IconPhone size={15} />
            <span>{primaryDoctor}</span>
          </a>
        )}
      </div>
    </section>
  );

  /* ================= TASKS TAB (DEFAULT) ================= */
  if (activeTab === "tasks") {
    return (
      <>
        <div>
          <h1 className="page-heading">Caregiver Task Board</h1>
          <p className="page-lead">
            Accept incoming requests, update progress, and confirm completion only after helping Asha.
          </p>
        </div>

        {quickRefStrip}

        {feedback && <div className="panel-ok notice-enter"><p className="alert-body">{feedback}</p></div>}
        {errorMsg && <div className="panel-alert notice-enter"><p className="alert-body">{errorMsg}</p></div>}

        <section className="kpi-grid">
          <div className={`kpi-card ${needsReply.length > 0 ? "is-warn" : ""}`}>
            <div className="kpi-top">
              <span>Needs Reply</span>
              <IconClock size={16} />
            </div>
            <p className="kpi-value tabular">{needsReply.length}</p>
            <p className="kpi-foot">Waiting to be accepted</p>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span>In Progress</span>
              <IconCheck size={16} />
            </div>
            <p className="kpi-value tabular">{inProgress.length}</p>
            <p className="kpi-foot">Accepted tasks</p>
          </div>

          <div className="kpi-card is-ok">
            <div className="kpi-top">
              <span>Completed</span>
              <IconCheck size={16} />
            </div>
            <p className="kpi-value tabular">{completed.length}</p>
            <p className="kpi-foot">Confirmed finished</p>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span>Pharmacy Orders</span>
              <IconBell size={16} />
            </div>
            <p className="kpi-value tabular">{activeOrders.length}</p>
            <p className="kpi-foot">Active test orders</p>
          </div>
        </section>

        <div className="two-col">
          <section>
            <p className="section-label">Needs Your Reply ({needsReply.length})</p>
            <div className="task-list">
              {needsReply.length === 0 ? (
                <div className="panel empty-state">No tasks waiting for acceptance.</div>
              ) : (
                needsReply.map(renderTaskCard)
              )}
            </div>
          </section>

          <section>
            <p className="section-label">In Progress ({inProgress.length})</p>
            <div className="task-list">
              {inProgress.length === 0 ? (
                <div className="panel empty-state">Accept a task to move it here.</div>
              ) : (
                inProgress.map(renderTaskCard)
              )}
            </div>
          </section>
        </div>

        <section>
          <p className="section-label">Completed History ({completed.length})</p>
          <div className="task-list">
            {completed.length === 0 ? (
              <div className="panel empty-state">No completed tasks yet.</div>
            ) : (
              completed.map(renderTaskCard)
            )}
          </div>
        </section>
      </>
    );
  }

  /* ================= PHARMACY PICKUPS TAB ================= */
  if (activeTab === "pharmacy") {
    return (
      <>
        <div>
          <h1 className="page-heading">Pharmacy Pickups & Orders</h1>
          <p className="page-lead">Track Asha’s Test Pharmacy orders and simulate partner updates.</p>
        </div>

        {pharmacyOrders.length === 0 ? (
          <div className="panel empty-state">No test pharmacy orders right now.</div>
        ) : (
          <PharmacyOrderList
            orders={pharmacyOrders}
            pharmacies={pharmacies}
            updatingOrderId={updatingOrderId}
            orderErrors={pharmacyOrderErrors}
            onAdvanceOrder={onAdvancePharmacyOrder}
          />
        )}
      </>
    );
  }

  /* ================= ALERTS TAB ================= */
  return (
    <>
      <div>
        <h1 className="page-heading">Caregiver Alerts</h1>
        <p className="page-lead">Assignments and reminders sent to you.</p>
      </div>
      <NotificationsPanel
        notifications={notifications}
        onMarkRead={onMarkNotificationRead}
        emptyText="No caregiver alerts right now."
      />
    </>
  );
}
