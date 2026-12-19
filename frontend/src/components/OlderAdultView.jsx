import { useState } from "react";
import {
  IconAlert,
  IconBag,
  IconBell,
  IconCar,
  IconCheck,
  IconClock,
  IconHelp,
  IconHome,
  IconMedical,
  IconPeople,
  IconPill,
  IconSend,
  IconStore,
} from "./Icons";
import PharmacyOrderPanel from "./PharmacyOrderPanel";
import PharmacyOrderList from "./PharmacyOrderList";
import { ReadAloudButton, VoiceMicButton } from "./VoiceControls";
import {
  AuthorisedPeopleSection,
  MedicalSummaryCards,
  NotificationsPanel,
} from "./shared";
import { formatTimeShort, REQUEST_STATUS_META } from "../utils/format";

const QUICK_HELP_OPTIONS = [
  { id: "Transport", label: "Auto / Transport", icon: IconCar, prompt: "I need an auto to go to the hospital." },
  { id: "Medicines", label: "Medicines", icon: IconPill, prompt: "I need help getting my medicines." },
  { id: "Groceries", label: "Groceries", icon: IconBag, prompt: "I need milk and vegetables from the shop." },
  { id: "Home Help", label: "Home Help", icon: IconHome, prompt: "I need someone to help me at home." },
];

export default function OlderAdultView({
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
  pharmacyOffline,
  updatingOrderId,
  pharmacyOrderErrors,
  onAnalyzeRequest,
  onCreateRequest,
  onCreateCheckIn,
  onMarkNotificationRead,
  onAddAuthorisedPerson,
  onDeleteAuthorisedPerson,
  onPlacePharmacyOrder,
  onAdvancePharmacyOrder,
}) {
  const [selectedCategory, setSelectedCategory] = useState("Transport");
  const [requestText, setRequestText] = useState("");
  const [analysis, setAnalysis] = useState(null);
  const [destination, setDestination] = useState("");
  const [preferredTime, setPreferredTime] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [helpError, setHelpError] = useState("");
  const [helpSuccess, setHelpSuccess] = useState("");
  const [showPharmacyPanel, setShowPharmacyPanel] = useState(false);
  const [checkInBusy, setCheckInBusy] = useState(false);
  const [takenMeds, setTakenMeds] = useState(() => {
    try {
      const saved = localStorage.getItem("care_circle_taken_meds");
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const activeRequests = requests.filter((r) => r.status !== "completed");
  const latestCheckIn = checkIns[0] || null;
  const activePharmacyCount = pharmacyOrders.filter(
    (o) => o.status !== "delivered" && o.status !== "cancelled"
  ).length;
  const medicines = medical?.medicines || [];
  const takenCount = medicines.filter((m) => takenMeds[m.name]).length;

  function toggleMedTaken(medName) {
    setTakenMeds((prev) => {
      const next = { ...prev, [medName]: !prev[medName] };
      try {
        localStorage.setItem("care_circle_taken_meds", JSON.stringify(next));
      } catch {
        // Ignore storage quota issues.
      }
      return next;
    });
  }

  async function handleAnalyze(event) {
    event?.preventDefault();
    if (!requestText.trim()) {
      setHelpError("Please speak or type what you need help with first.");
      return;
    }
    setAnalyzing(true);
    setHelpError("");
    setHelpSuccess("");
    try {
      const result = await onAnalyzeRequest({
        text: requestText.trim(),
        preferred_category: selectedCategory,
      });
      setAnalysis(result);
      setDestination(result.destination || "");
      setPreferredTime(result.preferred_time || "");
    } catch (err) {
      setHelpError(err?.message || "Could not check your request details.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleConfirmSend(event) {
    event.preventDefault();
    if (!analysis) return;
    if (!destination.trim()) {
      setHelpError("Please tell us which hospital or location you need help with.");
      return;
    }
    if (!preferredTime.trim()) {
      setHelpError("Please tell us what time you need help.");
      return;
    }
    setSubmitting(true);
    setHelpError("");
    try {
      await onCreateRequest({
        patient_id: "older_adult",
        category: analysis.category,
        title: analysis.description || requestText.trim(),
        details: `Requested by ${user.name} (${analysis.category}).`,
        destination: destination.trim(),
        preferred_time: preferredTime.trim(),
        urgency: analysis.urgency || "Normal",
        confirmed_by_user: true,
      });
      setAnalysis(null);
      setRequestText("");
      setDestination("");
      setPreferredTime("");
      setHelpSuccess(
        "Your request has been sent to Rohan Mehta (Primary Family Member). Note: This coordinates help with family — it does not book Ola, Uber, or Rapido."
      );
    } catch (err) {
      setHelpError(err?.message || "Could not send request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCheckIn(state) {
    setCheckInBusy(true);
    try {
      await onCreateCheckIn({ patient_id: "older_adult", state });
    } finally {
      setCheckInBusy(false);
    }
  }

  function openPharmacyFlow() {
    onTabChange("medical");
    setShowPharmacyPanel(true);
  }

  /* ================= OVERVIEW TAB ================= */
  if (activeTab === "home") {
    return (
      <>
        <div>
          <h1 className="page-heading">Good afternoon, {user.name.split(" ")[0]}</h1>
          <p className="page-lead">
            Ask for help, check today’s medicines, or see live updates from your family and caregiver.
          </p>
        </div>

        <section className="kpi-grid" aria-label="Care summary">
          <div className={`kpi-card ${activeRequests.length > 0 ? "is-warn" : "is-ok"}`}>
            <div className="kpi-top">
              <span>Active Requests</span>
              <IconClock size={16} />
            </div>
            <p className="kpi-value tabular">{activeRequests.length}</p>
            <p className="kpi-foot">{requests.length} total tracked</p>
          </div>

          <div className={`kpi-card ${latestCheckIn?.state === "fine" ? "is-ok" : latestCheckIn?.state === "need_check" ? "is-warn" : ""}`}>
            <div className="kpi-top">
              <span>Daily Check-In</span>
              <IconCheck size={16} />
            </div>
            <p className="kpi-value small-text">
              {latestCheckIn ? (latestCheckIn.state === "fine" ? "Doing fine" : "Check requested") : "Not sent yet"}
            </p>
            <p className="kpi-foot">
              {latestCheckIn ? formatTimeShort(latestCheckIn.created_at) : "Tap below to update family"}
            </p>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span>Medicines Taken</span>
              <IconPill size={16} />
            </div>
            <p className="kpi-value tabular">
              {takenCount}/{medicines.length}
            </p>
            <p className="kpi-foot">
              {activePharmacyCount > 0 ? `${activePharmacyCount} active test order` : "Today’s checklist"}
            </p>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span>Trusted People</span>
              <IconPeople size={16} />
            </div>
            <p className="kpi-value tabular">{authorisedPeople.length}</p>
            <p className="kpi-foot">Authorised contacts</p>
          </div>
        </section>

        <div className="two-col">
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            {/* Quick Ask for Help */}
            <section className="panel-tint">
              <div className="panel-header" style={{ marginBottom: 10 }}>
                <div>
                  <h2 className="card-title">Need help with anything?</h2>
                  <p className="card-text">
                    Speak or type a message — we will check missing details before sending.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-outline-sm"
                  onClick={() => onTabChange("help")}
                >
                  Open full form
                </button>
              </div>

              <div className="chip-grid" style={{ marginBottom: 12 }}>
                {QUICK_HELP_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      className={`choice-btn ${selectedCategory === opt.id ? "active" : ""}`}
                      onClick={() => {
                        setSelectedCategory(opt.id);
                        setRequestText(opt.prompt);
                        onTabChange("help");
                      }}
                    >
                      <Icon size={17} />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <button type="button" className="btn btn-primary btn-compact" onClick={() => onTabChange("help")}>
                  <IconHelp size={16} />
                  <span>Ask for Help</span>
                </button>
                <button type="button" className="btn btn-secondary btn-compact" onClick={openPharmacyFlow}>
                  <IconStore size={16} />
                  <span>Order Medicines (Test)</span>
                </button>
              </div>
            </section>

            {/* Active Requests Snapshot */}
            <section>
              <div className="section-header-row">
                <p className="section-label">Recent Requests</p>
                <button type="button" className="btn-ghost-sm" onClick={() => onTabChange("help")}>
                  View all ({requests.length})
                </button>
              </div>
              <div className="panel-tight">
                {requests.length === 0 ? (
                  <div className="empty-state">No requests yet. Tap “Ask for Help” whenever you need assistance.</div>
                ) : (
                  requests.slice(0, 4).map((req) => {
                    const meta = REQUEST_STATUS_META[req.status] || REQUEST_STATUS_META.pending;
                    return (
                      <div key={req.id} className="list-item">
                        <div className="item-header">
                          <p className="item-title">{req.title}</p>
                          <span className={`badge ${meta.cls}`}>{meta.label}</span>
                        </div>
                        <p className="item-sub tabular">
                          {req.destination} · {req.preferred_time || req.preferredTime} · {req.assigned_to || req.assignedTo}
                        </p>
                        <p className="item-note">{req.status_note || req.statusNote}</p>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            {/* Daily Check-In */}
            <section className="panel">
              <p className="section-label">Daily Check-In</p>
              <h3 className="card-title">How are you feeling today?</h3>
              <p className="card-text" style={{ marginBottom: 14 }}>
                Send a quick update straight to Rohan’s Family dashboard.
              </p>

              {latestCheckIn && (
                <div className={latestCheckIn.state === "fine" ? "panel-ok" : "panel-warn"} style={{ marginBottom: 12 }}>
                  <div className="alert-title-row">
                    {latestCheckIn.state === "fine" ? <IconCheck size={16} /> : <IconAlert size={16} />}
                    <span>{latestCheckIn.state === "fine" ? "Marked: Doing fine" : "Check-in requested"}</span>
                  </div>
                  <p className="alert-body tabular">{formatTimeShort(latestCheckIn.created_at)}</p>
                </div>
              )}

              <div className="btn-row">
                <button
                  type="button"
                  className="btn btn-calm"
                  disabled={checkInBusy}
                  onClick={() => handleCheckIn("fine")}
                >
                  <IconCheck size={16} />
                  <span>I am fine</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={checkInBusy}
                  onClick={() => handleCheckIn("need_check")}
                >
                  <span>Check on me</span>
                </button>
              </div>
            </section>

            {/* Updates / Notifications */}
            <section>
              <div className="section-header-row">
                <p className="section-label" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <IconBell size={14} />
                  Updates for You
                </p>
              </div>
              <NotificationsPanel
                notifications={notifications.slice(0, 5)}
                onMarkRead={onMarkNotificationRead}
                emptyText="No new updates yet."
              />
            </section>
          </div>
        </div>
      </>
    );
  }

  /* ================= GET HELP TAB (Real AI Analyze + Voice) ================= */
  if (activeTab === "help") {
    return (
      <>
        <div>
          <h1 className="page-heading">Get Help</h1>
          <p className="page-lead">
            Speak or type what you need. We check for missing details like destination and time before sending to your family.
          </p>
        </div>

        {helpSuccess && (
          <div className="panel-ok notice-enter" role="status">
            <div className="alert-title-row">
              <IconCheck size={17} />
              <span>Request Sent</span>
            </div>
            <p className="alert-body">{helpSuccess}</p>
          </div>
        )}

        <div className="two-col">
          <div>
            {!analysis ? (
              <form className="panel notice-enter" onSubmit={handleAnalyze}>
                <p className="section-label">Step 1 · Tell us what you need</p>
                <div className="chip-grid" style={{ marginBottom: 14 }}>
                  {QUICK_HELP_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        className={`choice-btn ${selectedCategory === opt.id ? "active" : ""}`}
                        onClick={() => {
                          setSelectedCategory(opt.id);
                          setRequestText(opt.prompt);
                          setHelpError("");
                        }}
                      >
                        <Icon size={17} />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                {selectedCategory === "Medicines" && (
                  <div className="pharmacy-shortcut notice-enter">
                    <div>
                      <p className="item-title" style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <IconStore size={16} />
                        Need a medicine refill?
                      </p>
                      <p className="item-note">
                        Send directly to a Test Pharmacy (Demo — no real medicines ordered).
                      </p>
                    </div>
                    <button
                      type="button"
                      className="btn btn-secondary btn-compact"
                      onClick={openPharmacyFlow}
                    >
                      Order from Test Pharmacy
                    </button>
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label" htmlFor="oa-help-text">
                    Your request
                  </label>
                  <textarea
                    id="oa-help-text"
                    className="form-textarea"
                    placeholder="Example: I need an auto to go to the hospital."
                    value={requestText}
                    onChange={(e) => {
                      setRequestText(e.target.value);
                      setHelpError("");
                    }}
                  />
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
                  <VoiceMicButton
                    label="Speak request"
                    onTranscript={(spoken) => {
                      setRequestText(spoken);
                      setHelpError("");
                    }}
                  />
                </div>

                {helpError && (
                  <div className="panel-alert" style={{ marginBottom: 12 }}>
                    <p className="alert-body">{helpError}</p>
                  </div>
                )}

                <button type="submit" className="btn btn-primary" disabled={analyzing}>
                  {analyzing ? "Checking details..." : "Continue & Check Missing Details"}
                </button>
              </form>
            ) : (
              <form className="panel notice-enter" onSubmit={handleConfirmSend}>
                <div className="panel-header" style={{ marginBottom: 10 }}>
                  <div>
                    <p className="section-label">Step 2 · Clarify & Confirm</p>
                    <h2 className="card-title">{analysis.category} Request</h2>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="badge badge-blue">
                      {analysis.source === "fallback" ? "Smart Check" : analysis.source.toUpperCase()}
                    </span>
                    <ReadAloudButton
                      text={
                        analysis.clarification_questions?.length
                          ? analysis.clarification_questions.join(" ")
                          : analysis.confirmation_summary
                      }
                    />
                  </div>
                </div>

                <p className="card-text" style={{ marginBottom: 12 }}>
                  “{analysis.description}”
                </p>

                {analysis.clarification_questions?.length > 0 && (
                  <div className="panel-warn" style={{ marginBottom: 14 }}>
                    <div className="alert-title-row">
                      <IconAlert size={16} />
                      <span>Please fill in these missing details</span>
                    </div>
                    <ul style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: "0.9rem" }}>
                      {analysis.clarification_questions.map((q) => (
                        <li key={q}>{q}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label" htmlFor="oa-dest">
                    Hospital or Location
                  </label>
                  <input
                    id="oa-dest"
                    className="form-input"
                    placeholder="e.g. City Hospital, Dadar"
                    value={destination}
                    onChange={(e) => {
                      setDestination(e.target.value);
                      setHelpError("");
                    }}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="oa-time">
                    Preferred Time
                  </label>
                  <input
                    id="oa-time"
                    className="form-input"
                    placeholder="e.g. Today at 4:00 PM"
                    value={preferredTime}
                    onChange={(e) => {
                      setPreferredTime(e.target.value);
                      setHelpError("");
                    }}
                  />
                </div>

                <div className="permission-box" style={{ marginBottom: 14 }}>
                  <IconAlert size={16} />
                  <span>{analysis.booking_disclaimer}</span>
                </div>

                {helpError && (
                  <div className="panel-alert" style={{ marginBottom: 12 }}>
                    <p className="alert-body">{helpError}</p>
                  </div>
                )}

                <div className="btn-row">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setAnalysis(null);
                      setHelpError("");
                    }}
                  >
                    Go Back
                  </button>
                  <button type="submit" className="btn btn-primary" disabled={submitting}>
                    <IconSend size={16} />
                    <span>{submitting ? "Sending..." : "Confirm & Send to Family"}</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          <section>
            <p className="section-label">Your Request History</p>
            <div className="task-list">
              {requests.length === 0 ? (
                <div className="panel empty-state">No requests created yet.</div>
              ) : (
                requests.map((req) => {
                  const meta = REQUEST_STATUS_META[req.status] || REQUEST_STATUS_META.pending;
                  return (
                    <article key={req.id} className={`task-card ${req.status === "escalated" ? "is-escalated" : ""}`}>
                      <div className="task-top">
                        <div>
                          <p className="item-title">{req.title}</p>
                          <div className="task-meta tabular" style={{ marginTop: 4 }}>
                            <span>{req.category}</span>
                            <span>{req.destination}</span>
                            <span>{req.preferred_time || req.preferredTime}</span>
                          </div>
                        </div>
                        <span className={`badge ${meta.cls}`}>{meta.label}</span>
                      </div>
                      <p className="order-status-note">{req.status_note || req.statusNote}</p>
                    </article>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </>
    );
  }

  /* ================= MEDICAL & TEST PHARMACY TAB ================= */
  if (activeTab === "medical") {
    return (
      <>
        <div className="section-header-row">
          <div>
            <h1 className="page-heading">Medical History & Pharmacy</h1>
            <p className="page-lead">
              Keep health facts ready for visits, check off daily medicines, and place test refills.
            </p>
          </div>
          {!showPharmacyPanel && (
            <button
              type="button"
              className="btn btn-primary btn-compact"
              onClick={() => setShowPharmacyPanel(true)}
            >
              <IconStore size={16} />
              <span>Order from Test Pharmacy</span>
            </button>
          )}
        </div>

        <MedicalSummaryCards medical={medical} />

        {/* Daily Medicines + Pharmacy Order Panel */}
        <section>
          <div className="section-header-row">
            <p className="section-label" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <IconMedical size={14} />
              Daily Medicines ({takenCount}/{medicines.length} taken today)
            </p>
          </div>

          <div className="panel-tight">
            {medicines.map((med) => {
              const checked = Boolean(takenMeds[med.name]);
              return (
                <label key={med.name} className={`med-row ${checked ? "is-taken" : ""}`}>
                  <input
                    type="checkbox"
                    className="med-check"
                    checked={checked}
                    onChange={() => toggleMedTaken(med.name)}
                  />
                  <div style={{ flex: 1 }}>
                    <p className="item-title">{med.name}</p>
                    <p className="item-sub">{med.schedule}</p>
                  </div>
                  <span className="badge badge-blue">{med.purpose}</span>
                </label>
              );
            })}
          </div>
        </section>

        {showPharmacyPanel && (
          <PharmacyOrderPanel
            pharmacies={pharmacies}
            isOffline={pharmacyOffline}
            onPlaceOrder={onPlacePharmacyOrder}
            onClose={() => setShowPharmacyPanel(false)}
          />
        )}

        <section>
          <div className="section-header-row">
            <p className="section-label">Test Pharmacy Orders ({pharmacyOrders.length})</p>
          </div>
          {pharmacyOrders.length === 0 ? (
            <div className="panel empty-state">
              No test pharmacy orders yet. Tap “Order from Test Pharmacy” above to test the flow.
            </div>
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

        <p className="footnote">
          Sample health record shown for coordination reference. Always follow your doctor’s latest prescription.
        </p>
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
