import { useState } from "react";
import {
  IconAlert,
  IconCalendar,
  IconCheck,
  IconClipboard,
  IconClock,
  IconHelp,
  IconMapPin,
  IconPill,
  IconSend,
  IconShield,
} from "./Icons";
import { ActivityTimeline, AuthorisedPeopleSection, NotificationsPanel } from "./shared";
import { REQUEST_STATUS_META, formatRelativeTime, getTimeGreeting } from "../utils/format";

export default function OlderAdultView({
  user,
  section = "home", // "home" | "family"
  medications = [],
  appointments = [],
  requests = [],
  authorisedPeople = [],
  checkIns = [],
  notifications = [],
  onTabChange,
  onOpenAppointments,
  onOpenEmergency,
  onLogMedication,
  onAnalyzeRequest,
  onCreateRequest,
  onCreateCheckIn,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
}) {
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [requestText, setRequestText] = useState("");
  const [category, setCategory] = useState("General Help");
  const [analysis, setAnalysis] = useState(null);
  const [clarifyAnswer, setClarifyAnswer] = useState("");
  const [busyAnalyze, setBusyAnalyze] = useState(false);
  const [busySubmit, setBusySubmit] = useState(false);
  const [reqNotice, setReqNotice] = useState("");
  const [reqError, setReqError] = useState("");

  const [checkInBusy, setCheckInBusy] = useState(false);
  const [checkInFeedback, setCheckInFeedback] = useState("");
  const [medBusyId, setMedBusyId] = useState(null);

  const [todayFormatted] = useState(() =>
    new Date().toLocaleDateString("en-IN", {
      weekday: "long",
      day: "numeric",
      month: "long",
    })
  );

  const takenCount = medications.filter((m) => m.today_status === "taken").length;
  const nextMed = medications.find((m) => m.today_status !== "taken") || null;
  const upcomingAppts = appointments.filter((a) => a.status === "upcoming");
  const nextAppt = upcomingAppts[0] || null;
  const latestCheckIn = checkIns[0] || null;
  const activeRequests = requests.filter((r) => r.status !== "completed");

  async function handleCheckIn(stateValue) {
    setCheckInBusy(true);
    setCheckInFeedback("");
    try {
      await onCreateCheckIn({
        state: stateValue,
        note: stateValue === "fine" ? "Checked in as feeling fine." : "Requested a family check-in.",
      });
      setCheckInFeedback(
        stateValue === "fine"
          ? "Check-in saved. Your family has been updated."
          : "Check-in request sent to your family and caregiver."
      );
    } catch (err) {
      setCheckInFeedback(err?.message || "Could not save check-in.");
    } finally {
      setCheckInBusy(false);
    }
  }

  async function handleQuickTakeMed(med) {
    setMedBusyId(med.id);
    try {
      await onLogMedication(med.id, {
        status: "taken",
        confirmed_by: user.name,
        note: `Confirmed from Home by ${user.name}`,
      });
    } finally {
      setMedBusyId(null);
    }
  }

  async function handleAnalyze(e) {
    e.preventDefault();
    if (!requestText.trim()) {
      setReqError("Please describe what help you need.");
      return;
    }
    setBusyAnalyze(true);
    setReqError("");
    setReqNotice("");
    try {
      const res = await onAnalyzeRequest({
        text: requestText.trim(),
        preferred_category: category,
      });
      setAnalysis(res);
    } catch (err) {
      setReqError(err?.message || "Could not analyze your request.");
    } finally {
      setBusyAnalyze(false);
    }
  }

  async function handleConfirmRequest() {
    setBusySubmit(true);
    setReqError("");
    try {
      const combined = clarifyAnswer.trim()
        ? `${requestText.trim()} (${clarifyAnswer.trim()})`
        : requestText.trim();
      const dest = (analysis?.destination || "").trim();
      const prefTime = (analysis?.preferred_time || "").trim();
      await onCreateRequest({
        category: analysis?.category || category,
        title: combined.slice(0, 120).padEnd(3, "."),
        details: combined,
        destination: dest.length >= 2 ? dest : "Home",
        preferred_time: prefTime.length >= 2 ? prefTime : "As soon as possible",
        urgency: analysis?.urgency || "Normal",
        confirmed_by_user: true,
      });
      setRequestText("");
      setClarifyAnswer("");
      setAnalysis(null);
      setShowRequestForm(false);
      setReqNotice("Your assistance request has been sent to your Care Circle.");
    } catch (err) {
      setReqError(err?.message || "Could not send request.");
    } finally {
      setBusySubmit(false);
    }
  }

  if (section === "family") {
    return (
      <div className="cc-stack view-enter">
        <section className="cc-card-soft">
          <h2 className="font-serif" style={{ margin: "0 0 4px", fontSize: "1.45rem" }}>
            Your Family &amp; Care Team
          </h2>
          <p style={{ margin: 0, color: "var(--ink-secondary)" }}>
            Call trusted family members or caregivers anytime with one tap.
          </p>
        </section>

        <AuthorisedPeopleSection people={authorisedPeople} canManage={false} />

        <NotificationsPanel
          notifications={notifications}
          onMarkRead={onMarkNotificationRead}
          onMarkAllRead={onMarkAllNotificationsRead}
          title="Recent Family Updates"
        />
      </div>
    );
  }

  return (
    <div className="cc-stack view-enter">
      {/* Large Deep Forest-Green Hero Dashboard Card */}
      <section className="cc-hero-card" aria-label="Daily Care Overview">
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 14, marginBottom: 18 }}>
          <div>
            <span className="cc-hero-meta" style={{ marginBottom: 10 }}>
              <IconCalendar size={14} />
              <span>{todayFormatted}</span>
            </span>
            <h2 className="font-serif" style={{ margin: "6px 0 4px", fontSize: "1.75rem" }}>
              {getTimeGreeting()}, {user.name.split(" ")[0]}
            </h2>
            <p className="cc-hero-sub">
              {takenCount} of {medications.length} medicines taken today · {upcomingAppts.length} upcoming appointment
              {upcomingAppts.length === 1 ? "" : "s"}
            </p>
          </div>
          <div className="cc-avatar cc-avatar-lg cc-avatar-hero" aria-hidden="true">
            {user.initials || "CC"}
          </div>
        </div>

        {/* Quick Actions Grid */}
        <div className="cc-grid-actions">
          <button
            type="button"
            className="cc-action-tile cc-action-tile-hero"
            onClick={onOpenAppointments}
          >
            <span className="cc-action-icon">
              <IconCalendar size={20} />
            </span>
            <span style={{ fontWeight: 700, fontSize: "0.95rem" }}>Schedule Appointment</span>
          </button>

          <button
            type="button"
            className="cc-action-tile cc-action-tile-hero"
            onClick={() => onTabChange("medicines")}
          >
            <span className="cc-action-icon">
              <IconPill size={20} />
            </span>
            <span style={{ fontWeight: 700, fontSize: "0.95rem" }}>Medication</span>
          </button>

          <button
            type="button"
            className="cc-action-tile cc-action-tile-hero"
            onClick={() => setShowRequestForm((v) => !v)}
          >
            <span className="cc-action-icon">
              <IconHelp size={20} />
            </span>
            <span style={{ fontWeight: 700, fontSize: "0.95rem" }}>Request Assistance</span>
          </button>

          <button
            type="button"
            className="cc-action-tile cc-action-tile-hero"
            onClick={() => {
              const el = document.getElementById("cc-senior-tasks");
              el?.scrollIntoView({ behavior: "smooth" });
            }}
          >
            <span className="cc-action-icon">
              <IconClipboard size={20} />
            </span>
            <span style={{ fontWeight: 700, fontSize: "0.95rem" }}>My Tasks</span>
          </button>
        </div>
      </section>

      {reqNotice && (
        <div className="cc-notice cc-notice-ok" role="status">
          <IconCheck size={18} />
          <span>{reqNotice}</span>
        </div>
      )}

      {/* Request Assistance Flow (when opened from Quick Action) */}
      {showRequestForm && (
        <section className="cc-card" aria-label="Request Assistance">
          <div className="cc-section-head">
            <h3 className="cc-section-title">Request Assistance</h3>
            <button
              type="button"
              className="cc-btn cc-btn-outline cc-btn-sm"
              onClick={() => {
                setShowRequestForm(false);
                setAnalysis(null);
              }}
            >
              Close
            </button>
          </div>

          {reqError && (
            <div className="cc-notice cc-notice-danger" role="alert" style={{ marginBottom: 12 }}>
              <IconAlert size={16} />
              <span>{reqError}</span>
            </div>
          )}

          {!analysis ? (
            <form onSubmit={handleAnalyze} className="cc-stack">
              <div className="cc-field">
                <label className="cc-label">What kind of help do you need?</label>
                <div className="cc-pills">
                  {["General Help", "Transport", "Groceries", "Medicine"].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`cc-pill ${category === cat ? "active" : ""}`}
                      onClick={() => setCategory(cat)}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>
              <div className="cc-field">
                <label className="cc-label" htmlFor="cc-help-desc">
                  Describe your request
                </label>
                <textarea
                  id="cc-help-desc"
                  className="cc-textarea"
                  placeholder="e.g. I need a ride to City Hospital tomorrow at 10 AM..."
                  value={requestText}
                  onChange={(e) => setRequestText(e.target.value)}
                />
              </div>
              <button type="submit" className="cc-btn cc-btn-primary" disabled={busyAnalyze}>
                <IconSend size={17} />
                <span>{busyAnalyze ? "Preparing..." : "Review Request"}</span>
              </button>
            </form>
          ) : (
            <div className="cc-stack">
              <div className="cc-card-warm" style={{ padding: 16 }}>
                <p style={{ margin: "0 0 6px", fontWeight: 700 }}>
                  {analysis.confirmation_summary || "Confirm your assistance request"}
                </p>
                <p style={{ margin: 0, fontSize: "0.9rem", color: "var(--ink-secondary)" }}>
                  Category: {analysis.category} · Urgency: {analysis.urgency}
                </p>
                {analysis.booking_disclaimer && (
                  <p style={{ margin: "8px 0 0", fontSize: "0.84rem", color: "var(--ink-muted)" }}>
                    {analysis.booking_disclaimer}
                  </p>
                )}
              </div>

              {Array.isArray(analysis.clarification_questions) && analysis.clarification_questions.length > 0 && (
                <div className="cc-field">
                  <label className="cc-label">
                    {analysis.clarification_questions[0]}
                  </label>
                  <input
                    className="cc-input"
                    placeholder="Add details (optional)..."
                    value={clarifyAnswer}
                    onChange={(e) => setClarifyAnswer(e.target.value)}
                  />
                </div>
              )}

              <div style={{ display: "flex", gap: 10 }}>
                <button
                  type="button"
                  className="cc-btn cc-btn-outline"
                  onClick={() => setAnalysis(null)}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="cc-btn cc-btn-primary"
                  style={{ flex: 1 }}
                  disabled={busySubmit}
                  onClick={handleConfirmRequest}
                >
                  <IconCheck size={17} />
                  <span>{busySubmit ? "Sending..." : "Confirm & Notify Care Circle"}</span>
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Daily Check-In + Next Medication Reminder */}
      <div className="cc-grid-2">
        {/* Daily Check-In Status */}
        <section className="cc-card" aria-label="Daily Check-In Status">
          <div className="cc-section-head">
            <h3 className="cc-section-title">Daily Check-In</h3>
            <span className={`cc-badge ${(latestCheckIn?.state || latestCheckIn?.status) === "fine" ? "cc-badge-ok" : "cc-badge-neutral"}`}>
              {latestCheckIn
                ? (latestCheckIn.state || latestCheckIn.status) === "fine"
                  ? "Feeling Fine"
                  : "Check Requested"
                : "Pending Today"}
            </span>
          </div>
          <p style={{ margin: "0 0 14px", color: "var(--ink-secondary)", fontSize: "0.94rem" }}>
            {latestCheckIn
              ? `Last check-in ${formatRelativeTime(latestCheckIn.created_at)}.`
              : "Let your family know how you are feeling today."}
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              className="cc-btn cc-btn-primary"
              style={{ flex: 1 }}
              disabled={checkInBusy}
              onClick={() => handleCheckIn("fine")}
            >
              <IconCheck size={17} />
              <span>I am fine</span>
            </button>
            <button
              type="button"
              className="cc-btn cc-btn-outline"
              style={{ flex: 1 }}
              disabled={checkInBusy}
              onClick={() => handleCheckIn("need_check")}
            >
              <span>Check on me</span>
            </button>
          </div>
          {checkInFeedback && (
            <p style={{ margin: "10px 0 0", fontSize: "0.86rem", color: "var(--green-primary)", fontWeight: 600 }}>
              {checkInFeedback}
            </p>
          )}
        </section>

        {/* Next Medication Reminder */}
        <section className="cc-card" aria-label="Next Medication Reminder">
          <div className="cc-section-head">
            <h3 className="cc-section-title">Next Medicine</h3>
            <button
              type="button"
              className="cc-btn cc-btn-outline cc-btn-sm"
              onClick={() => onTabChange("medicines")}
            >
              View All
            </button>
          </div>

          {nextMed ? (
            <div className="cc-card-soft" style={{ padding: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                <div>
                  <p style={{ margin: 0, fontWeight: 700, fontSize: "1.05rem" }}>{nextMed.name}</p>
                  <p style={{ margin: "2px 0 0", fontSize: "0.9rem", color: "var(--green-primary)", fontWeight: 600 }}>
                    {nextMed.dosage}
                  </p>
                  <p style={{ margin: "4px 0 0", fontSize: "0.84rem", color: "var(--ink-secondary)", display: "flex", alignItems: "center", gap: 5 }}>
                    <IconClock size={14} />
                    <span>
                      {nextMed.schedule_time} {nextMed.schedule_label ? `· ${nextMed.schedule_label}` : ""}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  className="cc-btn cc-btn-primary cc-btn-sm"
                  disabled={medBusyId === nextMed.id}
                  onClick={() => handleQuickTakeMed(nextMed)}
                >
                  <IconCheck size={15} />
                  <span>{medBusyId === nextMed.id ? "Saving..." : "Mark Taken"}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="cc-notice cc-notice-ok">
              <IconCheck size={18} />
              <span>All scheduled medicines for today are marked taken.</span>
            </div>
          )}
        </section>
      </div>

      {/* Upcoming Appointments */}
      <section className="cc-card" aria-label="Upcoming Appointments">
        <div className="cc-section-head">
          <h3 className="cc-section-title">Upcoming Appointments</h3>
          <button
            type="button"
            className="cc-btn cc-btn-secondary cc-btn-sm"
            onClick={onOpenAppointments}
          >
            Manage Visits
          </button>
        </div>

        {nextAppt ? (
          <div className="cc-card-warm" style={{ padding: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
              <div>
                <p style={{ margin: 0, fontWeight: 700, fontSize: "1.05rem" }}>{nextAppt.doctor_name}</p>
                <p style={{ margin: "4px 0 0", fontSize: "0.9rem", color: "var(--ink-secondary)" }}>
                  {nextAppt.appointment_date} at {nextAppt.appointment_time}
                  {nextAppt.specialty ? ` · ${nextAppt.specialty}` : ""}
                </p>
                {nextAppt.clinic_name && (
                  <p style={{ margin: "4px 0 0", fontSize: "0.86rem", color: "var(--ink-muted)", display: "flex", alignItems: "center", gap: 5 }}>
                    <IconMapPin size={14} />
                    <span>{nextAppt.clinic_name}</span>
                  </p>
                )}
              </div>
              <button
                type="button"
                className="cc-btn cc-btn-outline cc-btn-sm"
                onClick={onOpenAppointments}
              >
                Reschedule / Details
              </button>
            </div>
          </div>
        ) : (
          <p style={{ margin: 0, color: "var(--ink-muted)" }}>
            No upcoming appointments scheduled.
          </p>
        )}
      </section>

      {/* My Tasks / Active Care Requests */}
      <section id="cc-senior-tasks" className="cc-card" aria-label="My Tasks">
        <div className="cc-section-head">
          <h3 className="cc-section-title">My Tasks &amp; Assistance Requests</h3>
          <button
            type="button"
            className="cc-btn cc-btn-primary cc-btn-sm"
            onClick={() => setShowRequestForm(true)}
          >
            New Request
          </button>
        </div>

        {activeRequests.length === 0 ? (
          <p style={{ margin: 0, color: "var(--ink-muted)" }}>
            No active requests right now. Tap &ldquo;Request Assistance&rdquo; above anytime you need help.
          </p>
        ) : (
          <div>
            {activeRequests.slice(0, 5).map((req) => {
              const meta = REQUEST_STATUS_META[req.status] || REQUEST_STATUS_META.pending;
              return (
                <div key={req.id} className="cc-list-row">
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <span style={{ fontWeight: 700 }}>{req.category || "Care Request"}</span>
                      <span className={`cc-badge ${req.status === "escalated" ? "cc-badge-alert" : req.status === "completed" ? "cc-badge-ok" : "cc-badge-info"}`}>
                        {meta.label}
                      </span>
                    </div>
                    <p style={{ margin: "4px 0 0", fontSize: "0.94rem" }}>{req.title || req.details || req.description}</p>
                    <p style={{ margin: "2px 0 0", fontSize: "0.82rem", color: "var(--ink-muted)" }}>
                      Assigned to: {req.assigned_to || "Pending"}
                    </p>
                  </div>
                  <span style={{ fontSize: "0.78rem", color: "var(--ink-muted)", whiteSpace: "nowrap" }}>
                    {formatRelativeTime(req.created_at)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Emergency SOS Banner */}
      <section className="cc-sos-card" style={{ textAlign: "left" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <IconShield size={22} />
            <div>
              <p style={{ margin: 0, fontWeight: 700, color: "var(--emergency-dark)" }}>
                Need urgent help right now?
              </p>
              <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--ink-secondary)" }}>
                Open Emergency Assistance to alert your caregiver and family.
              </p>
            </div>
          </div>
          <button type="button" className="cc-btn cc-btn-emergency" onClick={onOpenEmergency}>
            <IconAlert size={18} />
            <span>Emergency SOS</span>
          </button>
        </div>
      </section>

      {/* Recent Family Updates & Activity */}
      <NotificationsPanel
        notifications={notifications}
        onMarkRead={onMarkNotificationRead}
        onMarkAllRead={onMarkAllNotificationsRead}
        title="Recent Family Updates"
      />

      <ActivityTimeline requests={requests} checkIns={checkIns} limit={5} />
    </div>
  );
}
