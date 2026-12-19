import { useEffect, useMemo, useState } from "react";
import {
  IconActivity,
  IconCheck,
  IconChevronDown,
  IconChevronUp,
  IconClock,
  IconPhone,
  IconSearch,
  IconShield,
  IconStore,
  IconX,
} from "./Icons";
import PharmacyOrderList from "./PharmacyOrderList";
import { ActivityTimeline, KpiCard, NotificationsPanel } from "./shared";
import {
  formatRelativeTime,
  formatTimeShort,
  normalizeMedical,
  normalizeRequest,
  REQUEST_STATUS_META,
} from "../utils/format";

const TASK_FILTER_KEYS = [
  { id: "all_open", label: "All Open" },
  { id: "needs_reply", label: "Needs Reply" },
  { id: "accepted", label: "In Progress" },
  { id: "Urgent", label: "Urgent" },
  { id: "Important", label: "Important" },
  { id: "Normal", label: "Normal" },
];

const ORDER_FILTER_KEYS = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "delivered", label: "Delivered" },
];

const NEEDS_REPLY_STATUSES = new Set(["pending", "assigned", "escalated"]);

let pendingOrderFilter = null;

function isOrderActive(order) {
  return order.status !== "delivered" && order.status !== "cancelled";
}

function getUrgencyBadgeClass(urgency) {
  if (urgency === "Urgent") return "badge-alert";
  if (urgency === "Important") return "badge-warn";
  return "badge-blue";
}

function matchesTaskQuery(req, normalizedQuery) {
  if (!normalizedQuery) return true;
  const haystack = [
    req.title,
    req.category,
    req.destination,
    req.preferred_time,
    req.assigned_to,
    req.urgency,
    req.status_note,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return haystack.includes(normalizedQuery);
}

function matchesTaskFilter(req, filterKey) {
  if (filterKey === "all_open") return req.status !== "completed";
  if (filterKey === "needs_reply") return NEEDS_REPLY_STATUSES.has(req.status);
  if (filterKey === "accepted") return req.status === "accepted";
  if (filterKey === "Urgent" || filterKey === "Important" || filterKey === "Normal") {
    return req.status !== "completed" && req.urgency === filterKey;
  }
  return req.status !== "completed";
}

export default function CaregiverView({
  user,
  activeTab,
  onTabChange,
  medical,
  requests = [],
  authorisedPeople = [],
  notifications = [],
  pharmacies = [],
  pharmacyOrders = [],
  updatingOrderId = null,
  pharmacyOrderErrors = {},
  onCaregiverAction,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onAdvancePharmacyOrder,
}) {
  const normalizedMedical = useMemo(() => normalizeMedical(medical), [medical]);
  const normalizedRequests = useMemo(
    () => requests.map(normalizeRequest).filter(Boolean),
    [requests]
  );

  const openCount = useMemo(
    () => normalizedRequests.filter((req) => req.status !== "completed").length,
    [normalizedRequests]
  );

  const [taskFilter, setTaskFilter] = useState("all_open");
  const [taskQuery, setTaskQuery] = useState("");
  const [completedOpen, setCompletedOpen] = useState(() => openCount === 0);
  const [orderFilter, setOrderFilter] = useState(() =>
    activeTab === "pharmacy" && pendingOrderFilter ? pendingOrderFilter : "all"
  );

  const [busyId, setBusyId] = useState(null);
  const [notesById, setNotesById] = useState({});
  const [rejectingId, setRejectingId] = useState(null);
  const [feedback, setFeedback] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (activeTab === "pharmacy" && pendingOrderFilter) {
      pendingOrderFilter = null;
    }
  }, [activeTab]);

  const patientName = normalizedMedical?.patient_name || "Asha Mehta";
  const patientFirstName = patientName.split(" ")[0] || "Asha";
  const bloodGroup = normalizedMedical?.blood_group || "—";
  const primaryDoctor = normalizedMedical?.primary_doctor || "Primary Doctor";
  const doctorPhone = normalizedMedical?.doctor_phone || "";
  const allergies = Array.isArray(normalizedMedical?.allergies) ? normalizedMedical.allergies : [];
  const primaryFamily = authorisedPeople.find((person) => person.primary);

  const needsReply = useMemo(
    () => normalizedRequests.filter((req) => NEEDS_REPLY_STATUSES.has(req.status)),
    [normalizedRequests]
  );
  const inProgress = useMemo(
    () => normalizedRequests.filter((req) => req.status === "accepted"),
    [normalizedRequests]
  );
  const completed = useMemo(
    () => normalizedRequests.filter((req) => req.status === "completed"),
    [normalizedRequests]
  );
  const activeOrders = useMemo(
    () => pharmacyOrders.filter(isOrderActive),
    [pharmacyOrders]
  );
  const deliveredOrders = useMemo(
    () => pharmacyOrders.filter((order) => order.status === "delivered"),
    [pharmacyOrders]
  );

  const taskFilterCounts = useMemo(
    () => ({
      all_open: openCount,
      needs_reply: needsReply.length,
      accepted: inProgress.length,
      Urgent: normalizedRequests.filter((req) => req.status !== "completed" && req.urgency === "Urgent").length,
      Important: normalizedRequests.filter((req) => req.status !== "completed" && req.urgency === "Important").length,
      Normal: normalizedRequests.filter((req) => req.status !== "completed" && req.urgency === "Normal").length,
    }),
    [normalizedRequests, openCount, needsReply.length, inProgress.length]
  );

  const normalizedTaskQuery = taskQuery.trim().toLowerCase();

  const filteredOpenTasks = useMemo(
    () =>
      normalizedRequests.filter(
        (req) => matchesTaskFilter(req, taskFilter) && matchesTaskQuery(req, normalizedTaskQuery)
      ),
    [normalizedRequests, taskFilter, normalizedTaskQuery]
  );

  const filteredCompletedTasks = useMemo(
    () => completed.filter((req) => matchesTaskQuery(req, normalizedTaskQuery)),
    [completed, normalizedTaskQuery]
  );

  const filteredOrders = useMemo(() => {
    if (orderFilter === "active") return activeOrders;
    if (orderFilter === "delivered") return deliveredOrders;
    return pharmacyOrders;
  }, [orderFilter, pharmacyOrders, activeOrders, deliveredOrders]);

  function openCompletedSection() {
    setCompletedOpen(true);
    requestAnimationFrame(() => {
      const target = document.getElementById("cg-completed-history");
      target?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function openPharmacyTab(nextFilter = "all") {
    pendingOrderFilter = nextFilter;
    if (onTabChange) {
      onTabChange("pharmacy");
    } else {
      setOrderFilter(nextFilter);
    }
  }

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
          ? `Accepted "${req.title}". ${patientFirstName} and family have been notified.`
          : action === "reject"
            ? `Declined "${req.title}". Family has been asked to reassign.`
            : `Marked "${req.title}" completed. ${patientFirstName} and family have been notified.`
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
    const timestamp = req.updated_at || req.created_at;
    const canRespond = NEEDS_REPLY_STATUSES.has(req.status);

    return (
      <article
        key={req.id}
        className={`task-card ${req.status === "escalated" ? "is-escalated" : ""}`}
      >
        <div className="task-top">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <p className="item-title">{req.title}</p>
              <span className={`badge ${getUrgencyBadgeClass(req.urgency)}`}>
                {req.urgency}
              </span>
            </div>
            <div className="task-meta tabular" style={{ marginTop: 6 }}>
              <span>{req.category}</span>
              {req.destination && <span>{req.destination}</span>}
              {req.preferred_time && <span>{req.preferred_time}</span>}
              <span>Assigned: {req.assigned_to}</span>
              {timestamp && (
                <span title={formatTimeShort(timestamp)}>
                  {formatRelativeTime(timestamp)}
                </span>
              )}
            </div>
          </div>
          <span className={`badge ${meta.cls}`}>{meta.label}</span>
        </div>

        {req.status_note && (
          <p className="order-status-note">{req.status_note}</p>
        )}

        {req.status !== "completed" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {(req.status === "accepted" || isRejecting) && (
              <input
                className="form-input"
                placeholder={
                  isRejecting
                    ? "Optional reason why you cannot take this task..."
                    : "Optional completion note (e.g. Dropped safely at clinic)..."
                }
                aria-label={
                  isRejecting
                    ? `Decline reason for ${req.title}`
                    : `Completion note for ${req.title}`
                }
                value={notesById[req.id] || ""}
                onChange={(event) =>
                  setNotesById((prev) => ({ ...prev, [req.id]: event.target.value }))
                }
              />
            )}

            <div className="task-actions">
              {canRespond && !isRejecting && (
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
                    onClick={() => {
                      setErrorMsg("");
                      setRejectingId(req.id);
                    }}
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
                    <span>{isBusy ? "Declining..." : "Confirm Decline"}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-compact"
                    disabled={isBusy}
                    onClick={() => {
                      setRejectingId(null);
                      setNotesById((prev) => ({ ...prev, [req.id]: "" }));
                    }}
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

  /* ================= ON-DUTY QUICK REFERENCE ================= */
  const quickRefStrip = (
    <section
      className="panel"
      aria-label="On-duty patient quick reference"
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 14,
        padding: "16px 20px",
      }}
    >
      <div style={{ minWidth: 0, flex: 1 }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
            marginBottom: 4,
          }}
        >
          <span style={{ color: "var(--brand)", display: "inline-flex" }}>
            <IconShield size={16} />
          </span>
          <p className="card-title" style={{ fontSize: "0.94rem" }}>
            On-Duty Reference · {patientName}
          </p>
          <span className="badge badge-blue">Blood {bloodGroup}</span>
        </div>
        <p className="field-note" style={{ color: "var(--ink-700)" }}>
          Allergies:{" "}
          <strong>{allergies.length > 0 ? allergies.join(", ") : "None recorded"}</strong>
        </p>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {primaryFamily && (
          <a
            href={`tel:${String(primaryFamily.phone || "").replace(/\s+/g, "")}`}
            className="btn btn-secondary btn-compact"
          >
            <IconPhone size={15} />
            <span>Call {String(primaryFamily.name || "").split(" ")[0]}</span>
          </a>
        )}
        {doctorPhone && (
          <a
            href={`tel:${doctorPhone.replace(/\s+/g, "")}`}
            className="btn btn-secondary btn-compact"
          >
            <IconPhone size={15} />
            <span>{primaryDoctor}</span>
          </a>
        )}
      </div>
    </section>
  );

  /* ================= TASK BOARD TAB ================= */
  if (activeTab === "tasks") {
    const hasActiveFilters = taskFilter !== "all_open" || Boolean(normalizedTaskQuery);

    return (
      <>
        <div>
          <h1 className="page-heading">Caregiver Task Board</h1>
          <p className="page-lead">
            Accept incoming requests, share updates, and confirm completion after helping {patientFirstName}.
          </p>
        </div>

        {quickRefStrip}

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

        <section className="kpi-grid" aria-label="Task summary">
          <KpiCard
            label="Needs Reply"
            value={needsReply.length}
            foot="Waiting to be accepted"
            icon={IconClock}
            tone={needsReply.length > 0 ? "warn" : undefined}
            active={taskFilter === "needs_reply"}
            onClick={() => setTaskFilter("needs_reply")}
          />
          <KpiCard
            label="In Progress"
            value={inProgress.length}
            foot="Accepted tasks"
            icon={IconActivity}
            active={taskFilter === "accepted"}
            onClick={() => setTaskFilter("accepted")}
          />
          <KpiCard
            label="Completed"
            value={completed.length}
            foot="View completed history"
            icon={IconCheck}
            tone="ok"
            onClick={openCompletedSection}
          />
          <KpiCard
            label="Pharmacy Orders"
            value={activeOrders.length}
            foot="Active test orders"
            icon={IconStore}
            onClick={() => openPharmacyTab("active")}
          />
        </section>

        <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="toolbar-row">
            <div className="search-wrap">
              <span className="search-icon" aria-hidden="true">
                <IconSearch size={16} />
              </span>
              <input
                type="search"
                className="search-input"
                placeholder="Search tasks..."
                aria-label="Search tasks or location"
                value={taskQuery}
                onChange={(event) => setTaskQuery(event.target.value)}
              />
              {taskQuery && (
                <button
                  type="button"
                  className="search-clear"
                  aria-label="Clear search"
                  onClick={() => setTaskQuery("")}
                >
                  <IconX size={15} />
                </button>
              )}
            </div>
            <span className="field-note tabular">
              Showing {filteredOpenTasks.length} of {openCount} open
            </span>
          </div>

          <div className="filter-bar" role="group" aria-label="Filter tasks by status or urgency">
            {TASK_FILTER_KEYS.map((item) => {
              const isActive = taskFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`filter-pill ${isActive ? "active" : ""}`}
                  aria-pressed={isActive}
                  onClick={() => setTaskFilter(item.id)}
                >
                  <span>{item.label}</span>
                  <span className="tabular" style={{ opacity: 0.78 }}>
                    {taskFilterCounts[item.id] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>

          {filteredOpenTasks.length === 0 ? (
            <div className="panel empty-state">
              <p style={{ margin: 0 }}>
                {hasActiveFilters
                  ? "No open tasks match your current search or filter."
                  : "No open tasks right now. You are all caught up."}
              </p>
              {hasActiveFilters && (
                <div className="empty-state-action">
                  <button
                    type="button"
                    className="btn-outline-sm"
                    onClick={() => {
                      setTaskFilter("all_open");
                      setTaskQuery("");
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="task-list">
              {filteredOpenTasks.map(renderTaskCard)}
            </div>
          )}
        </section>

        <section id="cg-completed-history" style={{ scrollMarginTop: 84 }}>
          <button
            type="button"
            className="collapse-toggle"
            aria-expanded={completedOpen}
            aria-controls="cg-completed-panel"
            onClick={() => setCompletedOpen((prev) => !prev)}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <span>Completed History</span>
              <span className="badge badge-ok tabular">{filteredCompletedTasks.length}</span>
            </span>
            {completedOpen ? <IconChevronUp size={17} /> : <IconChevronDown size={17} />}
          </button>

          {completedOpen && (
            <div id="cg-completed-panel" className="task-list" style={{ marginTop: 12 }}>
              {filteredCompletedTasks.length === 0 ? (
                <div className="panel empty-state">
                  {normalizedTaskQuery
                    ? "No completed tasks match your search."
                    : "No completed tasks yet."}
                </div>
              ) : (
                filteredCompletedTasks.map(renderTaskCard)
              )}
            </div>
          )}
        </section>

        <section className="panel">
          <div className="section-header-row">
            <p className="section-label">Recent Activity</p>
            <span className="field-note">Latest updates</span>
          </div>
          <ActivityTimeline
            requests={normalizedRequests}
            pharmacyOrders={pharmacyOrders}
            notifications={notifications}
            limit={6}
            emptyText="No recent caregiver activity yet."
          />
        </section>
      </>
    );
  }

  /* ================= PHARMACY PICKUPS TAB ================= */
  if (activeTab === "pharmacy") {
    const orderCounts = {
      all: pharmacyOrders.length,
      active: activeOrders.length,
      delivered: deliveredOrders.length,
    };

    return (
      <>
        <div>
          <h1 className="page-heading">Pharmacy Pickups & Orders</h1>
          <p className="page-lead">
            Track {patientFirstName}’s Test Pharmacy orders and simulate partner updates.
          </p>
        </div>

        <div className="toolbar-row">
          <div className="filter-bar" role="group" aria-label="Filter pharmacy orders">
            {ORDER_FILTER_KEYS.map((item) => {
              const isActive = orderFilter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`filter-pill ${isActive ? "active" : ""}`}
                  aria-pressed={isActive}
                  onClick={() => setOrderFilter(item.id)}
                >
                  <span>{item.label}</span>
                  <span className="tabular" style={{ opacity: 0.78 }}>
                    {orderCounts[item.id] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>
          <span className="field-note tabular">
            Showing {filteredOrders.length} of {pharmacyOrders.length}
          </span>
        </div>

        {pharmacyOrders.length === 0 ? (
          <div className="panel empty-state">No test pharmacy orders right now.</div>
        ) : filteredOrders.length === 0 ? (
          <div className="panel empty-state">
            <p style={{ margin: 0 }}>
              No {orderFilter === "active" ? "active" : "delivered"} test pharmacy orders right now.
            </p>
            <div className="empty-state-action">
              <button
                type="button"
                className="btn-outline-sm"
                onClick={() => setOrderFilter("all")}
              >
                Show all orders
              </button>
            </div>
          </div>
        ) : (
          <PharmacyOrderList
            orders={filteredOrders}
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
        onMarkAllRead={onMarkAllNotificationsRead}
        emptyText="No caregiver alerts right now."
      />
    </>
  );
}
