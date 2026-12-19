import { useEffect, useMemo, useState } from "react";
import {
  IconActivity,
  IconAlert,
  IconBell,
  IconCheck,
  IconClock,
  IconPeople,
  IconSearch,
  IconX,
} from "./Icons";
import PharmacyOrderList from "./PharmacyOrderList";
import {
  ActivityTimeline,
  AuthorisedPeopleSection,
  KpiCard,
  MedicalSummaryCards,
  NotificationsPanel,
} from "./shared";
import {
  formatRelativeTime,
  formatTimeShort,
  normalizeMedical,
  normalizeRequest,
  REQUEST_STATUS_META,
} from "../utils/format";

const REQUEST_FILTER_KEYS = [
  "all",
  "active",
  "pending",
  "assigned",
  "accepted",
  "escalated",
  "completed",
];

const ORDER_FILTER_KEYS = [
  { id: "all", label: "All" },
  { id: "active", label: "Active" },
  { id: "delivered", label: "Delivered" },
];

function getRequestFilterLabel(key) {
  if (key === "all") return "All";
  if (key === "active") return "Active";
  return REQUEST_STATUS_META[key]?.label || key;
}

function getUrgencyBadgeClass(urgency) {
  if (urgency === "Urgent") return "badge-alert";
  if (urgency === "Important") return "badge-warn";
  return "badge-blue";
}

function isOrderActive(order) {
  return order.status !== "delivered" && order.status !== "cancelled";
}

let pendingRequestFilter = null;

function getCheckInStateLabel(state) {
  return state === "fine" ? "Fine" : "Needs Check";
}

export default function FamilyView({
  user,
  activeTab,
  onTabChange,
  medical,
  requests = [],
  authorisedPeople = [],
  checkIns = [],
  notifications = [],
  pharmacies = [],
  pharmacyOrders = [],
  updatingOrderId = null,
  pharmacyOrderErrors = {},
  onAssignCaregiver,
  onEscalateRequest,
  onRunEscalationCheck,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onAddAuthorisedPerson,
  onDeleteAuthorisedPerson,
  onAdvancePharmacyOrder,
}) {
  const [statusFilter, setStatusFilter] = useState(() =>
    activeTab === "requests" && pendingRequestFilter ? pendingRequestFilter : "all"
  );
  const [requestQuery, setRequestQuery] = useState("");
  const [checkInQuery, setCheckInQuery] = useState("");
  const [orderFilter, setOrderFilter] = useState("all");
  const [escalationMinutes, setEscalationMinutes] = useState(2);

  useEffect(() => {
    if (activeTab === "requests" && pendingRequestFilter) {
      pendingRequestFilter = null;
    }
  }, [activeTab]);

  const [busyId, setBusyId] = useState(null);
  const [checkingEsc, setCheckingEsc] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const normalizedMedical = useMemo(() => normalizeMedical(medical), [medical]);
  const patientName = normalizedMedical?.patient_name || "Asha Mehta";
  const patientFirstName = patientName.split(" ")[0] || "Asha";

  const normalizedRequests = useMemo(
    () => requests.map(normalizeRequest).filter(Boolean),
    [requests]
  );

  const assignablePeople = useMemo(
    () => authorisedPeople.filter((person) => !person.primary),
    [authorisedPeople]
  );

  const requestCounts = useMemo(() => {
    const counts = {
      all: normalizedRequests.length,
      active: 0,
      pending: 0,
      assigned: 0,
      accepted: 0,
      escalated: 0,
      completed: 0,
    };
    for (const req of normalizedRequests) {
      if (Object.prototype.hasOwnProperty.call(counts, req.status)) {
        counts[req.status] += 1;
      }
      if (req.status === "assigned" || req.status === "accepted") {
        counts.active += 1;
      }
    }
    return counts;
  }, [normalizedRequests]);

  const actionQueue = useMemo(
    () => normalizedRequests.filter((req) => req.status !== "completed"),
    [normalizedRequests]
  );

  const filteredRequests = useMemo(() => {
    const needle = requestQuery.trim().toLowerCase();
    return normalizedRequests.filter((req) => {
      const matchesStatus =
        statusFilter === "all"
          ? true
          : statusFilter === "active"
            ? req.status === "assigned" || req.status === "accepted"
            : req.status === statusFilter;

      if (!matchesStatus) return false;
      if (!needle) return true;

      const haystack = [
        req.title,
        req.destination,
        req.category,
        req.assigned_to,
        req.status_note,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(needle);
    });
  }, [normalizedRequests, statusFilter, requestQuery]);

  const filteredCheckIns = useMemo(() => {
    const needle = checkInQuery.trim().toLowerCase();
    if (!needle) return checkIns;
    return checkIns.filter((chk) => {
      const stateLabel = chk.state === "fine" ? "fine doing fine" : "needs check check on me";
      const haystack = [chk.patient_name, chk.note, stateLabel]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [checkIns, checkInQuery]);

  const orderCounts = useMemo(() => {
    let active = 0;
    let delivered = 0;
    for (const order of pharmacyOrders) {
      if (isOrderActive(order)) active += 1;
      if (order.status === "delivered") delivered += 1;
    }
    return {
      all: pharmacyOrders.length,
      active,
      delivered,
    };
  }, [pharmacyOrders]);

  const filteredOrders = useMemo(() => {
    if (orderFilter === "active") return pharmacyOrders.filter(isOrderActive);
    if (orderFilter === "delivered") {
      return pharmacyOrders.filter((order) => order.status === "delivered");
    }
    return pharmacyOrders;
  }, [pharmacyOrders, orderFilter]);

  const latestCheckIn = checkIns[0] || null;
  const hasRequestFilters = statusFilter !== "all" || requestQuery.trim().length > 0;

  function jumpToRequests(nextFilter) {
    pendingRequestFilter = nextFilter;
    setStatusFilter(nextFilter);
    setRequestQuery("");
    onTabChange("requests");
  }

  function clearRequestFilters() {
    setStatusFilter("all");
    setRequestQuery("");
  }

  async function handleAssign(requestId, personId) {
    if (!personId || !onAssignCaregiver) return;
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
    if (!onEscalateRequest) return;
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

  async function handleRunEscalation() {
    if (!onRunEscalationCheck) return;
    setCheckingEsc(true);
    setErrorMsg("");
    setFeedback("");
    const ruleLabel = escalationMinutes === 0 ? "Immediate (Demo)" : `${escalationMinutes} min rule`;
    try {
      const result = await onRunEscalationCheck(escalationMinutes);
      const escalated = Array.isArray(result) ? result : [];
      setFeedback(
        escalated.length > 0
          ? `Escalated ${escalated.length} unresolved request(s) using the ${ruleLabel}.`
          : `Checked with ${ruleLabel}: no unresolved requests needed escalation.`
      );
    } catch (err) {
      setErrorMsg(err?.message || "Could not run escalation check.");
    } finally {
      setCheckingEsc(false);
    }
  }

  function renderEscalationControl() {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <select
          className="form-select"
          aria-label="Escalation check rule"
          value={escalationMinutes}
          disabled={checkingEsc}
          onChange={(event) => setEscalationMinutes(Number(event.target.value))}
          style={{ minHeight: 38, padding: "6px 10px", minWidth: 148, fontSize: "0.86rem" }}
        >
          <option value={2}>2 min rule</option>
          <option value={0}>Immediate (Demo)</option>
        </select>

        <button
          type="button"
          className="btn btn-secondary btn-compact"
          disabled={checkingEsc}
          onClick={handleRunEscalation}
        >
          <IconAlert size={15} />
          <span>{checkingEsc ? "Checking..." : "Run Escalation Check"}</span>
        </button>
      </div>
    );
  }

  function renderFeedbackBanners() {
    return (
      <>
        {feedback && (
          <div className="panel-ok notice-enter" role="status">
            <p className="alert-body" style={{ margin: 0 }}>{feedback}</p>
          </div>
        )}
        {errorMsg && (
          <div className="panel-alert notice-enter" role="alert">
            <p className="alert-body" style={{ margin: 0 }}>{errorMsg}</p>
          </div>
        )}
      </>
    );
  }

  function renderRequestCard(req) {
    const meta = REQUEST_STATUS_META[req.status] || REQUEST_STATUS_META.pending;
    const isCompleted = req.status === "completed";
    const isBusy = busyId === req.id;

    return (
      <article
        key={req.id}
        className={`task-card ${req.status === "escalated" ? "is-escalated" : ""}`}
      >
        <div className="task-top">
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <p className="item-title">{req.title}</p>
              {req.urgency && (
                <span className={`badge ${getUrgencyBadgeClass(req.urgency)}`}>
                  {req.urgency}
                </span>
              )}
            </div>
            <div className="task-meta tabular" style={{ marginTop: 6 }}>
              {req.category && <span>{req.category}</span>}
              {req.destination && <span>Destination: {req.destination}</span>}
              {req.preferred_time && <span>Time: {req.preferred_time}</span>}
              <span>Assigned: {req.assigned_to}</span>
            </div>
          </div>
          <span className={`badge ${meta.cls}`}>{meta.label}</span>
        </div>

        {req.status_note && <p className="item-note" style={{ margin: 0 }}>{req.status_note}</p>}

        {!isCompleted && (
          <div className="task-actions">
            <select
              className="form-select"
              aria-label={`Assign caregiver for ${req.title}`}
              value={req.assigned_person_id || ""}
              disabled={isBusy}
              onChange={(event) => handleAssign(req.id, event.target.value)}
            >
              <option value="">Assign caregiver...</option>
              {assignablePeople.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name} ({person.relation})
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
                <span>{isBusy ? "Updating..." : "Escalate"}</span>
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
        <div className="section-header-row" style={{ marginBottom: 0 }}>
          <div>
            <h1 className="page-heading">Family Coordination</h1>
            <p className="page-lead">
              Coordinating care for <strong>{patientName}</strong> · Signed in as {user?.name}.
            </p>
          </div>
          {renderEscalationControl()}
        </div>

        {renderFeedbackBanners()}

        <section className="kpi-grid" aria-label="Family overview summary">
          <KpiCard
            label="Needs Assignment"
            value={requestCounts.pending}
            foot="Waiting for a caregiver"
            icon={IconClock}
            tone={requestCounts.pending > 0 ? "warn" : undefined}
            onClick={() => jumpToRequests("pending")}
          />

          <KpiCard
            label="Escalated Alerts"
            value={requestCounts.escalated}
            foot="Sent to backup contact"
            icon={IconAlert}
            tone={requestCounts.escalated > 0 ? "alert" : undefined}
            onClick={() => jumpToRequests("escalated")}
          />

          <KpiCard
            label="Active / Assigned"
            value={requestCounts.active}
            foot={`${requestCounts.completed} completed`}
            icon={IconPeople}
            onClick={() => jumpToRequests("active")}
          />

          <KpiCard
            label={`${patientFirstName}’s Check-In`}
            value={
              latestCheckIn
                ? latestCheckIn.state === "fine"
                  ? "Doing fine"
                  : "Needs check"
                : "Awaiting"
            }
            foot={
              latestCheckIn
                ? formatRelativeTime(latestCheckIn.created_at)
                : "No check-in today"
            }
            icon={IconCheck}
            smallValue
            tone={
              latestCheckIn?.state === "fine"
                ? "ok"
                : latestCheckIn?.state === "need_check"
                  ? "warn"
                  : undefined
            }
            onClick={() => onTabChange("alerts")}
          />
        </section>

        <div className="two-col">
          <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
            <section>
              <div className="section-header-row">
                <p className="section-label">Action Queue ({actionQueue.length})</p>
                <button
                  type="button"
                  className="btn-ghost-sm"
                  onClick={() => jumpToRequests("all")}
                >
                  Manage all
                </button>
              </div>
              <div className="task-list">
                {actionQueue.length === 0 ? (
                  <div className="panel empty-state">
                    All care requests are completed.
                  </div>
                ) : (
                  actionQueue.map(renderRequestCard)
                )}
              </div>
            </section>

            <section>
              <div className="section-header-row">
                <p className="section-label" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <IconActivity size={14} />
                  Activity Timeline
                </p>
              </div>
              <div className="panel">
                <ActivityTimeline
                  requests={normalizedRequests}
                  checkIns={checkIns}
                  pharmacyOrders={pharmacyOrders}
                  notifications={notifications}
                  limit={8}
                  emptyText="No recent care activity yet."
                />
              </div>
            </section>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <section>
              <div className="section-header-row">
                <p className="section-label" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <IconBell size={14} />
                  Recent Alerts
                </p>
                <button
                  type="button"
                  className="btn-ghost-sm"
                  onClick={() => onTabChange("alerts")}
                >
                  View all
                </button>
              </div>
              <NotificationsPanel
                notifications={notifications.slice(0, 5)}
                onMarkRead={onMarkNotificationRead}
                onMarkAllRead={onMarkAllNotificationsRead}
                emptyText="No family alerts yet."
              />
            </section>

            <section>
              <div className="section-header-row">
                <p className="section-label">Daily Check-In</p>
                <button
                  type="button"
                  className="btn-ghost-sm"
                  onClick={() => onTabChange("alerts")}
                >
                  History
                </button>
              </div>
              <div className="panel-tight">
                {!latestCheckIn ? (
                  <div className="empty-state">
                    {patientFirstName} hasn’t checked in yet today.
                  </div>
                ) : (
                  checkIns.slice(0, 3).map((chk) => (
                    <div key={chk.id} className="list-item">
                      <div className="item-header">
                        <p className="item-title">{chk.patient_name}</p>
                        <span className={`badge ${chk.state === "fine" ? "badge-ok" : "badge-warn"}`}>
                          {getCheckInStateLabel(chk.state)}
                        </span>
                      </div>
                      {chk.note && <p className="item-sub">{chk.note}</p>}
                      <p
                        className="item-note tabular"
                        title={formatTimeShort(chk.created_at)}
                      >
                        {formatRelativeTime(chk.created_at)}
                      </p>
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

  /* ================= CARE REQUESTS TAB ================= */
  if (activeTab === "requests") {
    return (
      <>
        <div className="section-header-row" style={{ marginBottom: 0 }}>
          <div>
            <h1 className="page-heading">Care Requests</h1>
            <p className="page-lead">
              Search requests, assign trusted caregivers, and manage escalations.
            </p>
          </div>
          {renderEscalationControl()}
        </div>

        {renderFeedbackBanners()}

        <div className="toolbar-row">
          <div className="search-wrap">
            <span className="search-icon" aria-hidden="true">
              <IconSearch size={16} />
            </span>
            <input
              type="search"
              className="search-input"
              placeholder="Search requests or caregiver..."
              aria-label="Search care requests"
              value={requestQuery}
              onChange={(event) => setRequestQuery(event.target.value)}
            />
            {requestQuery && (
              <button
                type="button"
                className="search-clear"
                aria-label="Clear request search"
                onClick={() => setRequestQuery("")}
              >
                <IconX size={15} />
              </button>
            )}
          </div>
          <span className="field-note tabular">
            Showing {filteredRequests.length} of {normalizedRequests.length}
          </span>
        </div>

        <div className="filter-bar" role="group" aria-label="Filter requests by status">
          {REQUEST_FILTER_KEYS.map((key) => {
            const isActive = statusFilter === key;
            return (
              <button
                key={key}
                type="button"
                className={`filter-pill ${isActive ? "active" : ""}`}
                aria-pressed={isActive}
                onClick={() => setStatusFilter(key)}
              >
                <span>{getRequestFilterLabel(key)}</span>
                <span className="filter-count">{requestCounts[key] ?? 0}</span>
              </button>
            );
          })}
        </div>

        <div className="task-list">
          {filteredRequests.length === 0 ? (
            <div className="panel empty-state">
              <p style={{ margin: 0 }}>
                {normalizedRequests.length === 0
                  ? "No care requests recorded yet."
                  : "No care requests match your current search or filter."}
              </p>
              {hasRequestFilters && (
                <div className="empty-state-action">
                  <button
                    type="button"
                    className="btn-outline-sm"
                    onClick={clearRequestFilters}
                  >
                    Clear filters
                  </button>
                </div>
              )}
            </div>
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
          <h1 className="page-heading">Alerts & Check-Ins</h1>
          <p className="page-lead">
            Escalations, coordination updates, and daily check-in history for {patientFirstName}.
          </p>
        </div>

        <div className="two-col">
          <section>
            <p className="section-label">Notifications ({notifications.length})</p>
            <NotificationsPanel
              notifications={notifications}
              onMarkRead={onMarkNotificationRead}
              onMarkAllRead={onMarkAllNotificationsRead}
              emptyText="No notifications yet."
            />
          </section>

          <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="section-header-row" style={{ marginBottom: 0 }}>
              <p className="section-label">Check-In History ({checkIns.length})</p>
              <span className="field-note tabular">
                Showing {filteredCheckIns.length} of {checkIns.length}
              </span>
            </div>

            <div className="search-wrap" style={{ maxWidth: "100%" }}>
              <span className="search-icon" aria-hidden="true">
                <IconSearch size={16} />
              </span>
              <input
                type="search"
                className="search-input"
                placeholder="Search check-ins..."
                aria-label="Search check-in history"
                value={checkInQuery}
                onChange={(event) => setCheckInQuery(event.target.value)}
              />
              {checkInQuery && (
                <button
                  type="button"
                  className="search-clear"
                  aria-label="Clear check-in search"
                  onClick={() => setCheckInQuery("")}
                >
                  <IconX size={15} />
                </button>
              )}
            </div>

            <div className="panel-tight">
              {filteredCheckIns.length === 0 ? (
                <div className="empty-state">
                  <p style={{ margin: 0 }}>
                    {checkIns.length === 0
                      ? "No check-ins recorded yet."
                      : `No check-ins match "${checkInQuery.trim()}".`}
                  </p>
                  {checkInQuery.trim() && (
                    <div className="empty-state-action">
                      <button
                        type="button"
                        className="btn-outline-sm"
                        onClick={() => setCheckInQuery("")}
                      >
                        Clear search
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                filteredCheckIns.map((chk) => (
                  <div key={chk.id} className="list-item">
                    <div className="item-header">
                      <p className="item-title">{chk.patient_name}</p>
                      <span className={`badge ${chk.state === "fine" ? "badge-ok" : "badge-warn"}`}>
                        {getCheckInStateLabel(chk.state)}
                      </span>
                    </div>
                    {chk.note && <p className="item-sub">{chk.note}</p>}
                    <p
                      className="item-note tabular"
                      title={formatTimeShort(chk.created_at)}
                    >
                      {formatRelativeTime(chk.created_at)}
                    </p>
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
          <h1 className="page-heading">{patientFirstName}’s Medical Summary & Pharmacy</h1>
          <p className="page-lead">
            Emergency reference details and demo Test Pharmacy order tracking.
          </p>
        </div>

        <MedicalSummaryCards medical={normalizedMedical} />

        <section aria-label="Test pharmacy orders">
          <div className="toolbar-row">
            <div className="filter-bar" role="group" aria-label="Filter pharmacy orders">
              {ORDER_FILTER_KEYS.map((pill) => {
                const isActive = orderFilter === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    className={`filter-pill ${isActive ? "active" : ""}`}
                    aria-pressed={isActive}
                    onClick={() => setOrderFilter(pill.id)}
                  >
                    <span>{pill.label}</span>
                    <span className="filter-count">{orderCounts[pill.id] ?? 0}</span>
                  </button>
                );
              })}
            </div>
            <span className="field-note tabular">
              Showing {filteredOrders.length} of {pharmacyOrders.length}
            </span>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="panel empty-state" style={{ marginTop: 14 }}>
              <p style={{ margin: 0 }}>
                {pharmacyOrders.length === 0
                  ? "No test pharmacy orders placed yet."
                  : `No ${orderFilter} pharmacy orders right now.`}
              </p>
              {orderFilter !== "all" && pharmacyOrders.length > 0 && (
                <div className="empty-state-action">
                  <button
                    type="button"
                    className="btn-outline-sm"
                    onClick={() => setOrderFilter("all")}
                  >
                    Show all orders
                  </button>
                </div>
              )}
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
