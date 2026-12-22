import { useState } from "react";
import seniorsHero from "../../assets/seniors-hero.jpg";
import {
  IconAlert,
  IconCalendar,
  IconCheck,
  IconClock,
  IconHandHeart,
  IconHeart,
  IconPeople,
  IconPill,
  IconSend,
  IconShield,
  IconSmile,
} from "../ui/Icons";
import { ActivityTimeline, AuthorisedPeopleSection, NotificationsPanel } from "../ui/shared";
import FamilyConnectCard from "../ui/FamilyConnectCard";
import { REQUEST_STATUS_META, formatRelativeTime, getTimeGreeting } from "../../utils/format";

export default function OlderAdultView({
  user,
  section = "home", // "home" | "family"
  medications = [],
  appointments = [],
  requests = [],
  authorisedPeople = [],
  checkIns = [],
  notifications = [],
  familyLinks = null,
  activePatientId = "older_adult",
  onRegenerateFamilyCode,
  onConnectFamilyCode,
  onSelectSenior,
  onTabChange,
  onOpenAppointments,
  onOpenFamily,
  onOpenEmergency,
  onOpenCaregiverDashboard,
  onLogMedication,
  onAnalyzeRequest,
  onCreateRequest,
  onCreateCheckIn,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
}) {
  const [showCheckInChoices, setShowCheckInChoices] = useState(false);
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

  const isCaregiver = user.role !== "older_adult";
  const firstName = (user.name || "Friend").split(" ")[0];
  const pendingMedCount = medications.filter((m) => m.today_status !== "taken").length;
  const nextMed = medications.find((m) => m.today_status !== "taken") || null;
  const upcomingAppts = appointments.filter((a) => a.status === "upcoming");
  const nextAppt = upcomingAppts[0] || null;
  const latestCheckIn = checkIns[0] || null;
  const latestCheckState = latestCheckIn?.state || latestCheckIn?.status;
  const activeRequests = requests.filter((r) => r.status !== "completed");

  async function handleCheckIn(stateValue) {
    setCheckInBusy(true);
    setCheckInFeedback("");
    try {
      await onCreateCheckIn({
        state: stateValue,
        note:
          stateValue === "fine"
            ? "Checked in as feeling fine."
            : "Requested a family check-in.",
      });
      setShowCheckInChoices(false);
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
      setReqError(err?.message || "Could not review your request.");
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
            Family &amp; Care Team
          </h2>
          <p style={{ margin: 0, color: "var(--ink-secondary)" }}>
            Call trusted family members or caregivers anytime with one tap.
          </p>
        </section>

        <FamilyConnectCard
          user={user}
          familyLinks={familyLinks}
          activePatientId={activePatientId}
          onRegenerateCode={onRegenerateFamilyCode}
          onConnectCode={onConnectFamilyCode}
          onSelectSenior={onSelectSenior}
        />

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
      {/* Greeting + Warm Editorial Senior Couple Illustration */}
      <section className="cc-greet-row" aria-label="Welcome greeting">
        <div>
          <h2 className="cc-greet-title">
            {getTimeGreeting()},
            <br />
            {firstName}
          </h2>
          <p className="cc-greet-sub">
            {isCaregiver ? "Here is today's care summary" : "How are you feeling today?"}
          </p>
        </div>
        <div className="cc-greet-art-wrap">
          <img
            src={seniorsHero}
            alt="Smiling older Indian couple"
            className="cc-greet-art"
          />
        </div>
      </section>

      {/* Soft Peach Daily Wellness Check-In Card */}
      <section className="cc-wellness-card" aria-label="Daily Wellness Check-In">
        <div style={{ minWidth: 0, flex: 1 }}>
          <h3
            style={{
              margin: 0,
              fontFamily: "var(--font-sans)",
              fontSize: "1.12rem",
              fontWeight: 700,
              color: "var(--ink-primary)",
            }}
          >
            Daily Wellness
          </h3>
          <p style={{ margin: "4px 0 14px", fontSize: "0.9rem", color: "var(--ink-secondary)" }}>
            {latestCheckIn
              ? latestCheckState === "fine"
                ? `Feeling fine · ${formatRelativeTime(latestCheckIn.created_at)}`
                : `Check-in requested · ${formatRelativeTime(latestCheckIn.created_at)}`
              : "Let's take care of you today"}
          </p>

          {!showCheckInChoices ? (
            <button
              type="button"
              className="cc-btn cc-btn-primary cc-btn-pill cc-btn-sm"
              style={{ minHeight: 42, padding: "8px 20px" }}
              onClick={() => setShowCheckInChoices(true)}
            >
              {latestCheckIn ? "Update check in" : "Check in"}
            </button>
          ) : (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button
                type="button"
                className="cc-btn cc-btn-primary cc-btn-pill cc-btn-sm"
                disabled={checkInBusy}
                onClick={() => handleCheckIn("fine")}
              >
                <IconCheck size={15} />
                <span>I am fine</span>
              </button>
              <button
                type="button"
                className="cc-btn cc-btn-outline cc-btn-pill cc-btn-sm"
                disabled={checkInBusy}
                onClick={() => handleCheckIn("need_check")}
              >
                <span>Check on me</span>
              </button>
            </div>
          )}
        </div>

        <div className="cc-wellness-ring" aria-hidden="true">
          <div
            className={`cc-wellness-core ${
              latestCheckState === "fine"
                ? "checked"
                : latestCheckState === "need_check"
                  ? "need-check"
                  : ""
            }`}
          >
            {latestCheckState === "fine" ? <IconCheck size={28} /> : <IconSmile size={30} />}
          </div>
        </div>
      </section>

      {checkInFeedback && (
        <div className="cc-notice cc-notice-ok" role="status">
          <IconCheck size={17} />
          <span>{checkInFeedback}</span>
        </div>
      )}

      {reqNotice && (
        <div className="cc-notice cc-notice-ok" role="status">
          <IconCheck size={17} />
          <span>{reqNotice}</span>
        </div>
      )}

      {/* Caregiver Quick Access Banner when signed in as Caregiver or Family */}
      {isCaregiver && onOpenCaregiverDashboard && (
        <section className="cc-card-soft" style={{ padding: 16 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              flexWrap: "wrap",
            }}
          >
            <div>
              <p style={{ margin: 0, fontWeight: 700, fontSize: "0.98rem" }}>
                Caregiver Coordination Board
              </p>
              <p style={{ margin: "2px 0 0", fontSize: "0.84rem", color: "var(--ink-secondary)" }}>
                {activeRequests.length} active request{activeRequests.length === 1 ? "" : "s"} ·{" "}
                {pendingMedCount} pending medicine{pendingMedCount === 1 ? "" : "s"}
              </p>
            </div>
            <button
              type="button"
              className="cc-btn cc-btn-primary cc-btn-sm cc-btn-pill"
              onClick={onOpenCaregiverDashboard}
            >
              Open Board
            </button>
          </div>
        </section>
      )}

      {/* "What would you like to do?" — 3×2 Soft Pastel Action Grid */}
      <section aria-label="Quick actions">
        <h3
          style={{
            margin: "2px 0 12px",
            fontFamily: "var(--font-sans)",
            fontSize: "1.12rem",
            fontWeight: 700,
            color: "var(--ink-primary)",
          }}
        >
          What would you like to do?
        </h3>

        <div className="cc-pastel-grid">
          <button
            type="button"
            className="cc-pastel-tile cc-tile-rose"
            onClick={() => onTabChange("health")}
          >
            <span className="cc-pastel-tile-icon">
              <IconHeart size={22} />
            </span>
            <span className="cc-pastel-tile-title">Health</span>
            <span className="cc-pastel-tile-sub">Track &amp; summary</span>
          </button>

          <button
            type="button"
            className="cc-pastel-tile cc-tile-sky"
            onClick={() => onTabChange("health")}
          >
            <span className="cc-pastel-tile-icon">
              <IconPill size={22} />
            </span>
            <span className="cc-pastel-tile-title">Medication</span>
            <span className="cc-pastel-tile-sub">
              {pendingMedCount > 0 ? `${pendingMedCount} due today` : "All taken"}
            </span>
          </button>

          <button
            type="button"
            className="cc-pastel-tile cc-tile-sage"
            onClick={onOpenFamily}
          >
            <span className="cc-pastel-tile-icon">
              <IconPeople size={22} />
            </span>
            <span className="cc-pastel-tile-title">Connect</span>
            <span className="cc-pastel-tile-sub">Family &amp; team</span>
          </button>

          <button
            type="button"
            className="cc-pastel-tile cc-tile-lavender"
            onClick={onOpenAppointments}
          >
            <span className="cc-pastel-tile-icon">
              <IconCalendar size={22} />
            </span>
            <span className="cc-pastel-tile-title">Visits</span>
            <span className="cc-pastel-tile-sub">
              {upcomingAppts.length} upcoming
            </span>
          </button>

          <button
            type="button"
            className="cc-pastel-tile cc-tile-peach"
            onClick={() => setShowRequestForm((v) => !v)}
          >
            <span className="cc-pastel-tile-icon">
              <IconHandHeart size={22} />
            </span>
            <span className="cc-pastel-tile-title">Care Services</span>
            <span className="cc-pastel-tile-sub">Ask for help</span>
          </button>

          <button
            type="button"
            className="cc-pastel-tile cc-tile-mint"
            onClick={onOpenEmergency}
          >
            <span className="cc-pastel-tile-icon">
              <IconShield size={22} />
            </span>
            <span className="cc-pastel-tile-title">Emergency</span>
            <span className="cc-pastel-tile-sub">SOS &amp; contacts</span>
          </button>
        </div>
      </section>

      {/* Request Assistance Inline Card (opened by "Care Services") */}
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
              <textarea
                className="cc-textarea"
                placeholder="e.g. I need help going to City Hospital tomorrow at 10 AM..."
                value={requestText}
                onChange={(e) => setRequestText(e.target.value)}
              />
              <button type="submit" className="cc-btn cc-btn-primary" disabled={busyAnalyze}>
                <IconSend size={17} />
                <span>{busyAnalyze ? "Preparing..." : "Review Request"}</span>
              </button>
            </form>
          ) : (
            <div className="cc-stack">
              <div className="cc-card-warm" style={{ padding: 14 }}>
                <p style={{ margin: "0 0 4px", fontWeight: 700 }}>
                  {analysis.confirmation_summary || "Confirm your assistance request"}
                </p>
                <p style={{ margin: 0, fontSize: "0.88rem", color: "var(--ink-secondary)" }}>
                  Category: {analysis.category} · Urgency: {analysis.urgency}
                </p>
              </div>
              {Array.isArray(analysis.clarification_questions) &&
                analysis.clarification_questions.length > 0 && (
                  <input
                    className="cc-input"
                    placeholder={analysis.clarification_questions[0]}
                    value={clarifyAnswer}
                    onChange={(e) => setClarifyAnswer(e.target.value)}
                  />
                )}
              <div style={{ display: "flex", gap: 10 }}>
                <button type="button" className="cc-btn cc-btn-outline" onClick={() => setAnalysis(null)}>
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
                  <span>{busySubmit ? "Sending..." : "Confirm & Notify"}</span>
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Upcoming Appointment (Soft Peach Card — Eldora Style) */}
      <section aria-label="Upcoming appointments">
        <div className="cc-section-head" style={{ marginBottom: 10 }}>
          <h3
            style={{
              margin: 0,
              fontFamily: "var(--font-sans)",
              fontSize: "1.12rem",
              fontWeight: 700,
              color: "var(--ink-primary)",
            }}
          >
            Upcoming
          </h3>
          <button
            type="button"
            onClick={onOpenAppointments}
            style={{
              border: "none",
              background: "transparent",
              color: "var(--green-primary)",
              fontWeight: 600,
              fontSize: "0.88rem",
              padding: "4px 6px",
            }}
          >
            View all
          </button>
        </div>

        {nextAppt ? (
          <button type="button" className="cc-upcoming-card" onClick={onOpenAppointments}>
            <span className="cc-upcoming-icon">
              <IconCalendar size={22} />
            </span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <p style={{ margin: 0, fontWeight: 700, fontSize: "0.98rem", color: "var(--ink-primary)" }}>
                Doctor Appointment
              </p>
              <p style={{ margin: "2px 0 0", fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
                {nextAppt.doctor_name} · {nextAppt.appointment_date} · {nextAppt.appointment_time}
              </p>
              {nextAppt.clinic_name && (
                <p style={{ margin: "2px 0 0", fontSize: "0.84rem", color: "var(--ink-muted)" }}>
                  {nextAppt.clinic_name}
                </p>
              )}
            </div>
          </button>
        ) : (
          <button type="button" className="cc-upcoming-card" onClick={onOpenAppointments}>
            <span className="cc-upcoming-icon">
              <IconCalendar size={22} />
            </span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <p style={{ margin: 0, fontWeight: 700, fontSize: "0.98rem" }}>No upcoming visits</p>
              <p style={{ margin: "2px 0 0", fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
                Tap to schedule a doctor appointment
              </p>
            </div>
          </button>
        )}
      </section>

      {/* Next Medicine Reminder Card */}
      <section className="cc-card" aria-label="Next medication reminder">
        <div className="cc-section-head">
          <h3 className="cc-section-title" style={{ fontFamily: "var(--font-sans)", fontSize: "1.05rem", fontWeight: 700 }}>
            Next Medicine
          </h3>
          <button
            type="button"
            onClick={() => onTabChange("health")}
            style={{
              border: "none",
              background: "transparent",
              color: "var(--green-primary)",
              fontWeight: 600,
              fontSize: "0.86rem",
            }}
          >
            See schedule
          </button>
        </div>

        {nextMed ? (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
            <div style={{ minWidth: 0, flex: 1 }}>
              <p style={{ margin: 0, fontWeight: 700, fontSize: "1rem" }}>{nextMed.name}</p>
              <p style={{ margin: "2px 0 0", fontSize: "0.86rem", color: "var(--green-primary)", fontWeight: 600 }}>
                {nextMed.dosage}
              </p>
              <p style={{ margin: "3px 0 0", fontSize: "0.82rem", color: "var(--ink-muted)", display: "flex", alignItems: "center", gap: 4 }}>
                <IconClock size={13} />
                <span>
                  {nextMed.schedule_time} {nextMed.schedule_label ? `· ${nextMed.schedule_label}` : ""}
                </span>
              </p>
            </div>
            <button
              type="button"
              className="cc-btn cc-btn-primary cc-btn-pill cc-btn-sm"
              disabled={medBusyId === nextMed.id}
              onClick={() => handleQuickTakeMed(nextMed)}
            >
              <IconCheck size={15} />
              <span>{medBusyId === nextMed.id ? "Saving..." : "Mark Taken"}</span>
            </button>
          </div>
        ) : (
          <div className="cc-notice cc-notice-ok">
            <IconCheck size={17} />
            <span>All medicines for today are taken.</span>
          </div>
        )}
      </section>

      {/* Active Requests Summary (only when there are open items) */}
      {activeRequests.length > 0 && (
        <section className="cc-card" aria-label="Active care requests">
          <div className="cc-section-head">
            <h3 className="cc-section-title" style={{ fontFamily: "var(--font-sans)", fontSize: "1.05rem", fontWeight: 700 }}>
              Active Requests ({activeRequests.length})
            </h3>
          </div>
          <div>
            {activeRequests.slice(0, 3).map((req) => {
              const meta = REQUEST_STATUS_META[req.status] || REQUEST_STATUS_META.pending;
              return (
                <div key={req.id} className="cc-list-row">
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <span style={{ fontWeight: 700, fontSize: "0.94rem" }}>
                        {req.title || req.category}
                      </span>
                      <span
                        className={`cc-badge ${
                          req.status === "escalated" ? "cc-badge-alert" : "cc-badge-info"
                        }`}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <p style={{ margin: "2px 0 0", fontSize: "0.82rem", color: "var(--ink-muted)" }}>
                      Assigned: {req.assigned_to || "Pending"}
                    </p>
                  </div>
                  <span style={{ fontSize: "0.76rem", color: "var(--ink-muted)", whiteSpace: "nowrap" }}>
                    {formatRelativeTime(req.created_at)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <ActivityTimeline requests={requests} checkIns={checkIns} limit={4} />
    </div>
  );
}
