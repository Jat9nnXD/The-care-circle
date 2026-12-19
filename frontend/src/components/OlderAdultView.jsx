import { useEffect, useMemo, useRef, useState } from "react";
import {
  IconActivity,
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
  IconSearch,
  IconSend,
  IconStore,
  IconX,
} from "./Icons";
import PharmacyOrderPanel from "./PharmacyOrderPanel";
import PharmacyOrderList from "./PharmacyOrderList";
import { ReadAloudButton, VoiceMicButton } from "./VoiceControls";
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
  getTimeGreeting,
  getTodayKey,
  normalizeMedical,
  normalizeRequest,
  REQUEST_STATUS_META,
} from "../utils/format";

const QUICK_HELP_OPTIONS = [
  {
    id: "Transport",
    label: "Auto / Transport",
    icon: IconCar,
    prompt: "I need an auto to go to the hospital.",
  },
  {
    id: "Medicines",
    label: "Medicines",
    icon: IconPill,
    prompt: "I need help getting my medicines.",
  },
  {
    id: "Groceries",
    label: "Groceries",
    icon: IconBag,
    prompt: "I need milk and vegetables from the shop.",
  },
  {
    id: "Home Help",
    label: "Home Help",
    icon: IconHome,
    prompt: "I need someone to help me at home.",
  },
];

const CATEGORY_FACILITY_OPTIONS = {
  Groceries: {
    heading: "Choose Grocery Platform (Coordinated by Family)",
    note: "Your family or caregiver will place this order on your chosen platform — Care Circle does not place live Blinkit/BigBasket/Instamart orders.",
    options: [
      { id: "Blinkit", label: "Blinkit", sub: "10–15 min quick delivery" },
      { id: "BigBasket", label: "BigBasket", sub: "Scheduled & fresh groceries" },
      { id: "Swiggy Instamart", label: "Swiggy Instamart", sub: "Express daily essentials" },
    ],
  },
  Transport: {
    heading: "Choose Transport Facility",
    note: "Care Circle coordinates this ride with your family/caregiver — it does not automatically book Uber, Ola, or Rapido.",
    options: [
      { id: "Uber Auto", label: "Uber Auto", sub: "Auto-rickshaw via Uber" },
      { id: "Ola Auto", label: "Ola Auto", sub: "Auto-rickshaw via Ola" },
      { id: "Rapido Auto", label: "Rapido Auto", sub: "Auto-rickshaw via Rapido" },
      { id: "Personal Cab", label: "Personal Cab", sub: "Private cab with caregiver" },
    ],
  },
  "Home Help": {
    heading: "Select Home Help Service & Estimated Rate",
    note: "Estimated local caregiver rates shown for planning; your family confirms final arrangement.",
    options: [
      { id: "Basic Home Help (₹250/hr)", label: "Basic Home Help", sub: "₹250 / hr · Chores & water" },
      { id: "Mobility & Meal Support (₹350/hr)", label: "Mobility & Meals", sub: "₹350 / hr · Walking & meals" },
      { id: "Half-Day Assistant (₹900 / 4 hrs)", label: "Half-Day Care", sub: "₹900 / 4 hrs · Extended help" },
    ],
  },
};

const STATUS_FILTER_KEYS = Object.keys(REQUEST_STATUS_META);

const DEFAULT_BOOKING_DISCLAIMER =
  "Note: The Care Circle coordinates help with your family and caregivers. It does not automatically book an Ola, Uber, or Rapido ride.";

function readTakenMeds(storageKey) {
  try {
    const saved = localStorage.getItem(storageKey);
    const parsed = saved ? JSON.parse(saved) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export default function OlderAdultView({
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
  pharmacyOffline = false,
  updatingOrderId = null,
  pharmacyOrderErrors = {},
  onAnalyzeRequest,
  onCreateRequest,
  onCreateCheckIn,
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  onAddAuthorisedPerson,
  onDeleteAuthorisedPerson,
  onPlacePharmacyOrder,
  onAdvancePharmacyOrder,
}) {
  const todayKey = getTodayKey();
  const medStorageKey = `care_circle_taken_meds_${todayKey}`;

  const [selectedCategory, setSelectedCategory] = useState("Transport");
  const [selectedFacility, setSelectedFacility] = useState("Uber Auto");
  const [requestText, setRequestText] = useState("");
  const [analysis, setAnalysis] = useState(null);
  const [destination, setDestination] = useState("");
  const [preferredTime, setPreferredTime] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [helpError, setHelpError] = useState("");
  const [helpSuccess, setHelpSuccess] = useState("");

  const [historyQuery, setHistoryQuery] = useState("");
  const [historyStatus, setHistoryStatus] = useState("all");

  const [showPharmacyPanel, setShowPharmacyPanel] = useState(false);
  const [checkInBusy, setCheckInBusy] = useState(false);
  const [checkInError, setCheckInError] = useState("");
  const [checkInNotice, setCheckInNotice] = useState("");

  const [takenMeds, setTakenMeds] = useState(() => readTakenMeds(medStorageKey));
  const focusTargetRef = useRef(null);

  useEffect(() => {
    if (activeTab !== "medical" || !focusTargetRef.current) {
      return undefined;
    }
    const targetId = focusTargetRef.current;
    focusTargetRef.current = null;
    const rafId = requestAnimationFrame(() => {
      const el = document.getElementById(targetId);
      if (el) {
        el.scrollIntoView({ behavior: "auto", block: "start" });
        el.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== "medical" || !showPharmacyPanel) {
      return undefined;
    }
    const rafId = requestAnimationFrame(() => {
      const el = document.getElementById("oa-pharmacy-panel");
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        el.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(rafId);
  }, [activeTab, showPharmacyPanel]);

  const normalizedMedical = useMemo(() => normalizeMedical(medical), [medical]);
  const normalizedRequests = useMemo(
    () => requests.map((req) => normalizeRequest(req)).filter(Boolean),
    [requests]
  );

  const medicines = Array.isArray(normalizedMedical?.medicines)
    ? normalizedMedical.medicines
    : [];
  const takenCount = medicines.filter((med) => Boolean(takenMeds[med.name])).length;

  const activeRequests = useMemo(
    () => normalizedRequests.filter((req) => req.status !== "completed"),
    [normalizedRequests]
  );
  const latestCheckIn = checkIns[0] || null;
  const activePharmacyCount = pharmacyOrders.filter(
    (order) => order.status !== "delivered" && order.status !== "cancelled"
  ).length;
  const unreadNotifCount = notifications.filter((item) => !item.read).length;

  const statusCounts = useMemo(() => {
    const counts = { all: normalizedRequests.length };
    for (const key of STATUS_FILTER_KEYS) {
      counts[key] = 0;
    }
    for (const req of normalizedRequests) {
      if (Object.hasOwn(counts, req.status)) {
        counts[req.status] += 1;
      }
    }
    return counts;
  }, [normalizedRequests]);

  const filteredRequests = useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    return normalizedRequests.filter((req) => {
      if (historyStatus !== "all" && req.status !== historyStatus) {
        return false;
      }
      if (!q) return true;
      const haystack = [req.title, req.destination, req.category, req.assigned_to]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [normalizedRequests, historyQuery, historyStatus]);

  const firstName = (user?.name || "Asha").split(" ")[0];
  const greeting = getTimeGreeting();

  function toggleMedTaken(medName) {
    const activeKey = `care_circle_taken_meds_${getTodayKey()}`;
    setTakenMeds((prev) => {
      const next = { ...prev, [medName]: !prev[medName] };
      try {
        localStorage.setItem(activeKey, JSON.stringify(next));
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
      const detailSuffix = selectedFacility ? ` · Preferred option: ${selectedFacility}` : "";
      await onCreateRequest({
        patient_id: "older_adult",
        category: analysis.category,
        title: analysis.description || requestText.trim(),
        details: `Requested by ${user?.name || "Asha Mehta"} (${analysis.category})${detailSuffix}.`,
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
        "Your request has been sent to Rohan Mehta (Primary Family Member). Note: This coordinates help with family — it does not automatically book Ola, Uber, or Rapido."
      );
    } catch (err) {
      setHelpError(err?.message || "Could not send request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCheckIn(state) {
    setCheckInBusy(true);
    setCheckInError("");
    setCheckInNotice("");
    try {
      await onCreateCheckIn({ patient_id: "older_adult", state });
      setCheckInNotice(
        state === "fine"
          ? "Check-in saved — your family can see you are doing fine today."
          : "Alert sent — your family has been asked to check on you."
      );
    } catch (err) {
      setCheckInError(
        err?.message || "Could not send your check-in right now. Please try again or call family."
      );
    } finally {
      setCheckInBusy(false);
    }
  }

  function jumpToCheckIn() {
    const el = document.getElementById("oa-checkin");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.focus({ preventScroll: true });
    }
  }

  function openDailyMedicines() {
    focusTargetRef.current = "oa-daily-meds";
    onTabChange("medical");
  }

  function openPharmacyFlow() {
    focusTargetRef.current = null;
    onTabChange("medical");
    setShowPharmacyPanel(true);
  }

  function clearHistoryFilters() {
    setHistoryQuery("");
    setHistoryStatus("all");
  }

  /* ================= HOME TAB ================= */
  if (activeTab === "home") {
    const checkInTone =
      latestCheckIn?.state === "fine"
        ? "ok"
        : latestCheckIn?.state === "need_check"
          ? "warn"
          : undefined;
    const checkInValue = latestCheckIn
      ? latestCheckIn.state === "fine"
        ? "Doing fine"
        : "Check requested"
      : "Not sent yet";
    const checkInFoot = latestCheckIn
      ? formatRelativeTime(latestCheckIn.created_at) || formatTimeShort(latestCheckIn.created_at)
      : "Jump to daily check-in";

    return (
      <>
        <div>
          <h1 className="page-heading">
            {greeting}, {firstName}
          </h1>
          <p className="page-lead">
            Ask for help, check today’s medicines, or follow calm updates from your care circle.
          </p>
        </div>

        <section className="kpi-grid" aria-label="Care summary shortcuts">
          <KpiCard
            label="Active Requests"
            value={activeRequests.length}
            foot={`${normalizedRequests.length} total tracked`}
            icon={IconClock}
            tone={activeRequests.length > 0 ? "warn" : "ok"}
            onClick={() => onTabChange("help")}
          />

          <KpiCard
            label="Daily Check-In"
            value={checkInValue}
            foot={checkInFoot}
            icon={IconCheck}
            tone={checkInTone}
            smallValue
            onClick={jumpToCheckIn}
          />

          <KpiCard
            label="Medicines Taken"
            value={`${takenCount}/${medicines.length}`}
            foot={
              activePharmacyCount > 0
                ? `${activePharmacyCount} active test order${activePharmacyCount === 1 ? "" : "s"}`
                : "Today’s checklist"
            }
            icon={IconPill}
            tone={medicines.length > 0 && takenCount === medicines.length ? "ok" : undefined}
            onClick={openDailyMedicines}
          />

          <KpiCard
            label="Trusted People"
            value={authorisedPeople.length}
            foot="Authorised contacts"
            icon={IconPeople}
            onClick={() => onTabChange("people")}
          />
        </section>

        <div className="two-col">
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <section className="panel-tint">
              <div className="panel-header" style={{ marginBottom: 12 }}>
                <div>
                  <h2 className="card-title">Need help with anything?</h2>
                  <p className="card-text">
                    Speak or type a message — we check missing details before sending to your family.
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
                        setSelectedFacility(CATEGORY_FACILITY_OPTIONS[opt.id]?.options?.[0]?.id || "");
                        setRequestText(opt.prompt);
                        setHelpError("");
                        setHelpSuccess("");
                        onTabChange("help");
                      }}
                    >
                      <Icon size={17} />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <button
                  type="button"
                  className="btn btn-primary btn-compact"
                  onClick={() => onTabChange("help")}
                >
                  <IconHelp size={16} />
                  <span>Ask for Help</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-compact"
                  onClick={openPharmacyFlow}
                >
                  <IconStore size={16} />
                  <span>Order Medicines (Test)</span>
                </button>
              </div>
            </section>

            <section className="panel">
              <div className="section-header-row">
                <p
                  className="section-label"
                  style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                >
                  <IconActivity size={14} />
                  Recent Activity
                </p>
                <button
                  type="button"
                  className="btn-ghost-sm"
                  onClick={() => onTabChange("help")}
                >
                  View requests ({normalizedRequests.length})
                </button>
              </div>

              <ActivityTimeline
                requests={normalizedRequests}
                checkIns={checkIns}
                pharmacyOrders={pharmacyOrders}
                notifications={notifications}
                limit={7}
                emptyText="No recent activity yet. Requests, check-ins, and updates will appear here."
              />
            </section>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <section
              id="oa-checkin"
              tabIndex={-1}
              className="panel"
              style={{ scrollMarginTop: 84 }}
              aria-label="Daily Check-In"
            >
              <p className="section-label">Daily Check-In</p>
              <h2 className="card-title">How are you feeling today?</h2>
              <p className="card-text" style={{ marginBottom: 14 }}>
                Send a calm update straight to your family’s coordination view.
              </p>

              {latestCheckIn && (
                <div
                  className={latestCheckIn.state === "fine" ? "panel-ok" : "panel-warn"}
                  style={{ marginBottom: 12 }}
                >
                  <div className="alert-title-row">
                    {latestCheckIn.state === "fine" ? (
                      <IconCheck size={16} />
                    ) : (
                      <IconAlert size={16} />
                    )}
                    <span>
                      {latestCheckIn.state === "fine"
                        ? "Marked: Doing fine"
                        : "Check-in requested"}
                    </span>
                  </div>
                  <p className="alert-body tabular">
                    {formatTimeShort(latestCheckIn.created_at)}
                    {latestCheckIn.created_at
                      ? ` · ${formatRelativeTime(latestCheckIn.created_at)}`
                      : ""}
                  </p>
                </div>
              )}

              {checkInNotice && (
                <div className="panel-ok notice-enter" role="status" style={{ marginBottom: 12 }}>
                  <p className="alert-body">{checkInNotice}</p>
                </div>
              )}

              {checkInError && (
                <div className="panel-alert notice-enter" role="alert" style={{ marginBottom: 12 }}>
                  <p className="alert-body">{checkInError}</p>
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
                  <span>{checkInBusy ? "Sending..." : "I am fine"}</span>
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

            <section>
              <div className="section-header-row">
                <p
                  className="section-label"
                  style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                >
                  <IconBell size={14} />
                  Updates for You
                </p>
                {unreadNotifCount > 0 && (
                  <span className="badge badge-blue tabular">{unreadNotifCount} unread</span>
                )}
              </div>
              <NotificationsPanel
                notifications={notifications.slice(0, 5)}
                onMarkRead={onMarkNotificationRead}
                onMarkAllRead={onMarkAllNotificationsRead}
                emptyText="No new updates right now."
              />
            </section>
          </div>
        </div>
      </>
    );
  }

  /* ================= GET HELP TAB ================= */
  if (activeTab === "help") {
    const hasActiveFilters = historyQuery.trim().length > 0 || historyStatus !== "all";

    return (
      <>
        <div className="row-between" style={{ alignItems: "flex-start" }}>
          <div>
            <h1 className="page-heading">Get Help</h1>
            <p className="page-lead">
              Speak or type what you need. We check for missing details like destination and time before sending to your family.
            </p>
          </div>
          <button
            type="button"
            className="btn-outline-sm"
            onClick={() => onTabChange("home")}
          >
            Back to Home
          </button>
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
                        aria-pressed={selectedCategory === opt.id}
                        onClick={() => {
                          setSelectedCategory(opt.id);
                          setSelectedFacility(CATEGORY_FACILITY_OPTIONS[opt.id]?.options?.[0]?.id || "");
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

                {CATEGORY_FACILITY_OPTIONS[selectedCategory] && (
                  <div className="panel-tint notice-enter" style={{ marginBottom: 14, padding: 14 }}>
                    <p className="field-label" style={{ marginBottom: 8 }}>
                      {CATEGORY_FACILITY_OPTIONS[selectedCategory].heading}
                    </p>
                    <div className="chip-grid" style={{ marginBottom: 8 }}>
                      {CATEGORY_FACILITY_OPTIONS[selectedCategory].options.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`choice-btn ${selectedFacility === opt.id ? "active" : ""}`}
                          aria-pressed={selectedFacility === opt.id}
                          style={{ flexDirection: "column", alignItems: "flex-start", gap: 2, padding: "10px 12px" }}
                          onClick={() => setSelectedFacility(opt.id)}
                        >
                          <span style={{ fontWeight: 650 }}>{opt.label}</span>
                          <span className="field-note" style={{ fontSize: "0.78rem" }}>{opt.sub}</span>
                        </button>
                      ))}
                    </div>
                    <p className="field-note">{CATEGORY_FACILITY_OPTIONS[selectedCategory].note}</p>
                  </div>
                )}

                {selectedCategory === "Medicines" && (
                  <div className="pharmacy-shortcut notice-enter">
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <p
                        className="item-title"
                        style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                      >
                        <IconStore size={16} />
                        <span>Need a medicine refill?</span>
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
                    onChange={(event) => {
                      setRequestText(event.target.value);
                      setHelpError("");
                    }}
                  />
                </div>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: 10,
                    flexWrap: "wrap",
                    marginBottom: 14,
                  }}
                >
                  <VoiceMicButton
                    label="Speak request"
                    onTranscript={(spoken) => {
                      setRequestText(spoken);
                      setHelpError("");
                    }}
                  />
                </div>

                {helpError && (
                  <div className="panel-alert" role="alert" style={{ marginBottom: 12 }}>
                    <p className="alert-body">{helpError}</p>
                  </div>
                )}

                <button type="submit" className="btn btn-primary" disabled={analyzing}>
                  {analyzing ? "Checking details..." : "Continue & Check Missing Details"}
                </button>
              </form>
            ) : (
              <form className="panel notice-enter" onSubmit={handleConfirmSend}>
                <div className="panel-header" style={{ marginBottom: 12 }}>
                  <div>
                    <p className="section-label">Step 2 · Clarify & Confirm</p>
                    <h2 className="card-title">{analysis.category} Request</h2>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span className="badge badge-blue">
                      {analysis.source === "fallback"
                        ? "Smart Check"
                        : String(analysis.source || "AI").toUpperCase()}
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
                    <ul style={{ margin: "4px 0 0", paddingLeft: 18, fontSize: "0.89rem" }}>
                      {analysis.clarification_questions.map((question) => (
                        <li key={question}>{question}</li>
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
                    onChange={(event) => {
                      setDestination(event.target.value);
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
                    onChange={(event) => {
                      setPreferredTime(event.target.value);
                      setHelpError("");
                    }}
                  />
                </div>

                <div className="permission-box" style={{ marginBottom: 14 }} role="note">
                  <span style={{ flexShrink: 0, marginTop: 1 }}>
                    <IconAlert size={16} />
                  </span>
                  <span>{analysis.booking_disclaimer || DEFAULT_BOOKING_DISCLAIMER}</span>
                </div>

                {helpError && (
                  <div className="panel-alert" role="alert" style={{ marginBottom: 12 }}>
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

          <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div className="section-header-row" style={{ marginBottom: 0 }}>
              <p className="section-label">Your Request History</p>
              <span className="field-note tabular">
                Showing {filteredRequests.length} of {normalizedRequests.length}
              </span>
            </div>

            <div className="toolbar-row">
              <div className="search-wrap" style={{ maxWidth: "100%" }}>
                <span className="search-icon" aria-hidden="true">
                  <IconSearch size={16} />
                </span>
                <input
                  type="search"
                  className="search-input"
                  placeholder="Search requests or place..."
                  aria-label="Search request history"
                  value={historyQuery}
                  onChange={(event) => setHistoryQuery(event.target.value)}
                />
                {historyQuery && (
                  <button
                    type="button"
                    className="search-clear"
                    aria-label="Clear search"
                    onClick={() => setHistoryQuery("")}
                  >
                    <IconX size={15} />
                  </button>
                )}
              </div>
            </div>

            <div className="filter-bar" role="group" aria-label="Filter request history by status">
              <button
                type="button"
                className={`filter-pill ${historyStatus === "all" ? "active" : ""}`}
                aria-pressed={historyStatus === "all"}
                onClick={() => setHistoryStatus("all")}
              >
                <span>All</span>
                <span className="filter-count">{statusCounts.all}</span>
              </button>
              {STATUS_FILTER_KEYS.map((statusKey) => {
                const meta = REQUEST_STATUS_META[statusKey];
                const isActive = historyStatus === statusKey;
                return (
                  <button
                    key={statusKey}
                    type="button"
                    className={`filter-pill ${isActive ? "active" : ""}`}
                    aria-pressed={isActive}
                    onClick={() => setHistoryStatus(statusKey)}
                  >
                    <span>{meta.label}</span>
                    <span className="filter-count">{statusCounts[statusKey] || 0}</span>
                  </button>
                );
              })}
            </div>

            <div className="task-list">
              {filteredRequests.length === 0 ? (
                <div className="panel empty-state">
                  <p style={{ margin: 0 }}>
                    {hasActiveFilters
                      ? "No requests match your current search or status filter."
                      : "No requests created yet."}
                  </p>
                  {hasActiveFilters && (
                    <div className="empty-state-action">
                      <button
                        type="button"
                        className="btn-outline-sm"
                        onClick={clearHistoryFilters}
                      >
                        Clear filters
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                filteredRequests.map((req) => {
                  const meta = REQUEST_STATUS_META[req.status] || REQUEST_STATUS_META.pending;
                  return (
                    <article
                      key={req.id}
                      className={`task-card ${req.status === "escalated" ? "is-escalated" : ""}`}
                    >
                      <div className="task-top">
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <p className="item-title">{req.title}</p>
                          <div className="task-meta tabular" style={{ marginTop: 4 }}>
                            <span>{req.category}</span>
                            {req.destination && <span>{req.destination}</span>}
                            {req.preferred_time && <span>{req.preferred_time}</span>}
                          </div>
                        </div>
                        <span className={`badge ${meta.cls}`}>{meta.label}</span>
                      </div>

                      <p className="item-note" style={{ margin: 0 }}>
                        Assigned: {req.assigned_to}
                      </p>

                      {req.status_note && <p className="order-status-note">{req.status_note}</p>}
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
        <div className="section-header-row" style={{ marginBottom: 0 }}>
          <div>
            <h1 className="page-heading">Medical History & Pharmacy</h1>
            <p className="page-lead">
              Keep health facts ready for visits, track today’s medicines, and place test refills.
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

        <MedicalSummaryCards medical={normalizedMedical} />

        <section
          id="oa-daily-meds"
          tabIndex={-1}
          style={{ scrollMarginTop: 84 }}
          aria-label="Daily Medicines Checklist"
        >
          <div className="section-header-row">
            <p
              className="section-label"
              style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
            >
              <IconMedical size={14} />
              Daily Medicines ({takenCount}/{medicines.length} taken on {todayKey})
            </p>
            <span className="field-note">Resets automatically each day</span>
          </div>

          <div className="panel-tight">
            {medicines.length === 0 ? (
              <div className="empty-state">No daily medicines listed yet.</div>
            ) : (
              medicines.map((med) => {
                const checked = Boolean(takenMeds[med.name]);
                return (
                  <label key={med.name} className={`med-row ${checked ? "is-taken" : ""}`}>
                    <input
                      type="checkbox"
                      className="med-check"
                      checked={checked}
                      onChange={() => toggleMedTaken(med.name)}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p className="item-title">{med.name}</p>
                      <p className="item-sub">{med.schedule}</p>
                    </div>
                    <span className="badge badge-blue">{med.purpose}</span>
                  </label>
                );
              })
            )}
          </div>
        </section>

        {showPharmacyPanel && (
          <div id="oa-pharmacy-panel" tabIndex={-1} style={{ scrollMarginTop: 84 }}>
            <PharmacyOrderPanel
              pharmacies={pharmacies}
              isOffline={pharmacyOffline}
              onPlaceOrder={onPlacePharmacyOrder}
              onClose={() => setShowPharmacyPanel(false)}
            />
          </div>
        )}

        <section aria-label="Test Pharmacy Order Tracking">
          {pharmacyOrders.length === 0 ? (
            <div>
              <p className="section-label">Test Pharmacy Orders (0)</p>
              <div className="panel empty-state">
                No test pharmacy orders yet. Select “Order from Test Pharmacy” above to test the demo flow.
              </div>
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
