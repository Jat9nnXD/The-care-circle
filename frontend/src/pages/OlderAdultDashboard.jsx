import { useEffect, useRef, useState } from "react";
import {
  IconAlert,
  IconBag,
  IconCar,
  IconCheck,
  IconChevronRight,
  IconClock,
  IconHelp,
  IconHome,
  IconMedical,
  IconMic,
  IconPeople,
  IconPhone,
  IconPill,
  IconPlus,
  IconShield,
  IconStore,
} from "../components/Icons";
import PharmacyOrderPanel from "../components/PharmacyOrderPanel";
import { MEDICAL_PROFILE } from "../data/mockData";

const PHARMACY_STATUS_LABELS = {
  sent: "Sent",
  confirmed: "Confirmed",
  preparing: "Preparing",
  ready: "Ready",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const STATUS_META = {
  pending: { label: "Waiting for reply", cls: "badge-warn" },
  accepted: { label: "On the way / Accepted", cls: "badge-blue" },
  completed: { label: "Completed", cls: "badge-ok" },
  escalated: { label: "Urgent alert sent", cls: "badge-alert" },
};

const QUICK_HELP_OPTIONS = [
  { id: "Transport", label: "Auto / Transport", icon: IconCar, prompt: "I need an auto to go to the hospital." },
  { id: "Medicines", label: "Medicines", icon: IconPill, prompt: "I need help getting my medicines." },
  { id: "Groceries", label: "Groceries", icon: IconBag, prompt: "I need milk and vegetables from the shop." },
  { id: "Home Help", label: "Home Help", icon: IconHome, prompt: "I need someone to help me at home." },
];

/* Simple frontend-only clarification helper until FastAPI + LLM is connected */
function analyzeRequestDraft(text, chosenCategory) {
  const lower = text.toLowerCase();
  const isTransport =
    chosenCategory === "Transport" ||
    lower.includes("auto") ||
    lower.includes("hospital") ||
    lower.includes("cab") ||
    lower.includes("ride") ||
    lower.includes("doctor");

  return {
    category: isTransport ? "Transport" : chosenCategory || "General Help",
    description: text.trim(),
    needsDestination: isTransport && !lower.includes("city hospital") && !lower.includes("clinic"),
    needsTime: !lower.includes("am") && !lower.includes("pm") && !lower.includes("now") && !lower.includes("today"),
    urgency: lower.includes("urgent") || lower.includes("pain") || lower.includes("emergency")
      ? "Urgent"
      : isTransport
        ? "Important"
        : "Normal",
  };
}

export default function OlderAdultDashboard({
  user,
  requests,
  authorisedPeople,
  pharmacies,
  pharmacyOrders,
  pharmacyOffline,
  onCreateRequest,
  onAddAuthorisedPerson,
  onPlacePharmacyOrder,
}) {
  const [activeTab, setActiveTab] = useState("home");
  const [checkInStatus, setCheckInStatus] = useState(null);
  const [showPharmacyPanel, setShowPharmacyPanel] = useState(false);
  const pharmacySectionRef = useRef(null);

  useEffect(() => {
    if (activeTab === "medical" && showPharmacyPanel && pharmacySectionRef.current) {
      pharmacySectionRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [activeTab, showPharmacyPanel]);

  function openPharmacyOrderFlow() {
    setActiveTab("medical");
    setShowPharmacyPanel(true);
  }

  // Help request flow state (text -> clarify missing details -> confirm -> saved)
  const [selectedCategory, setSelectedCategory] = useState("Transport");
  const [requestText, setRequestText] = useState("");
  const [draft, setDraft] = useState(null);
  const [destinationInput, setDestinationInput] = useState("");
  const [timeInput, setTimeInput] = useState("");
  const [requestError, setRequestError] = useState("");
  const [createdBanner, setCreatedBanner] = useState("");

  // Add authorised person inline form
  const [showAddPerson, setShowAddPerson] = useState(false);
  const [newPersonName, setNewPersonName] = useState("");
  const [newPersonRelation, setNewPersonRelation] = useState("");
  const [newPersonPhone, setNewPersonPhone] = useState("");
  const [personError, setPersonError] = useState("");

  const activeRequestsCount = requests.filter((r) => r.status !== "completed").length;

  function handleCheckDraft(event) {
    event.preventDefault();
    if (!requestText.trim()) {
      setRequestError("Please type what you need help with, or tap a button above.");
      return;
    }
    setRequestError("");
    setCreatedBanner("");
    const parsed = analyzeRequestDraft(requestText, selectedCategory);
    setDraft(parsed);
    setDestinationInput(parsed.needsDestination ? "" : "City Hospital");
    setTimeInput(parsed.needsTime ? "" : "Today");
  }

  function handleConfirmRequest(event) {
    event.preventDefault();
    if (!draft) return;

    if (draft.needsDestination && !destinationInput.trim()) {
      setRequestError("Please tell us which hospital or place you want to go to.");
      return;
    }
    if (draft.needsTime && !timeInput.trim()) {
      setRequestError("Please tell us what time you need help.");
      return;
    }

    const newTask = {
      id: `req-${Date.now()}`,
      category: draft.category,
      title: draft.description,
      details: `Requested via Care Circle (${draft.category}).`,
      destination: destinationInput.trim() || "Home",
      preferredTime: timeInput.trim() || "As soon as possible",
      urgency: draft.urgency,
      status: "pending",
      assignedTo: "Not assigned yet",
      createdAt: "Just now",
      statusNote: "Sent to Rohan Mehta (Primary Family Member). Waiting for a reply.",
    };

    onCreateRequest(newTask);
    setDraft(null);
    setRequestText("");
    setDestinationInput("");
    setTimeInput("");
    setRequestError("");
    setCreatedBanner(
      "Your request has been sent to Rohan Mehta. This does not book an Ola or Uber — your family will coordinate the ride for you."
    );
  }

  function handleAddPerson(event) {
    event.preventDefault();
    if (!newPersonName.trim() || !newPersonRelation.trim() || !newPersonPhone.trim()) {
      setPersonError("Please fill in name, relationship, and phone number.");
      return;
    }
    const parts = newPersonName.trim().split(/\s+/);
    const initials = parts
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("");

    onAddAuthorisedPerson({
      id: `p-${Date.now()}`,
      initials: initials || "TP",
      name: newPersonName.trim(),
      relation: newPersonRelation.trim(),
      role: "Authorised Helper",
      phone: newPersonPhone.trim(),
      permissions: "Can receive your help requests and coordinate assistance.",
      primary: false,
    });

    setNewPersonName("");
    setNewPersonRelation("");
    setNewPersonPhone("");
    setPersonError("");
    setShowAddPerson(false);
  }

  return (
    <>
      <main key={activeTab} className="page-content has-bottom-nav view-enter">
        {/* ==================== HOME TAB ==================== */}
        {activeTab === "home" && (
          <>
            <div>
              <h1 className="page-heading">Hello, {user.name.split(" ")[0]}</h1>
              <p className="page-lead">What would you like to do today?</p>
            </div>

            {/* Clear Primary Action: Get Help */}
            <section className="panel-primary stagger-1">
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                <span style={{ color: "var(--blue-700)", display: "flex" }}>
                  <IconHelp size={23} />
                </span>
                <h2 className="card-title">Need help with anything?</h2>
              </div>
              <p className="card-text" style={{ marginBottom: 16 }}>
                Ask for an auto to the hospital, medicines, groceries, or someone to visit.
              </p>
              <button
                type="button"
                className="btn btn-white"
                onClick={() => setActiveTab("help")}
              >
                Ask for Help Now
              </button>
            </section>

            {/* Simple 3 Big Navigation Cards matching what older adults ask for */}
            <div className="stagger-2">
              <p className="section-label">Your Care Information</p>
              <div className="action-list">
                <button
                  type="button"
                  className="action-tile"
                  onClick={() => setActiveTab("medical")}
                >
                  <div className="tile-icon">
                    <IconMedical size={24} />
                  </div>
                  <div className="tile-body">
                    <p className="tile-title">My Medical History</p>
                    <p className="tile-desc">
                      Blood group, allergies, daily medicines & doctor
                    </p>
                  </div>
                  <span className="tile-chevron">
                    <IconChevronRight />
                  </span>
                </button>

                <button
                  type="button"
                  className="action-tile"
                  onClick={() => setActiveTab("people")}
                >
                  <div className="tile-icon tile-icon-ok">
                    <IconPeople size={24} />
                  </div>
                  <div className="tile-body">
                    <p className="tile-title">My Authorised People</p>
                    <p className="tile-desc">
                      {authorisedPeople.length} trusted family & caregivers you can call
                    </p>
                  </div>
                  <span className="tile-chevron">
                    <IconChevronRight />
                  </span>
                </button>

                <button
                  type="button"
                  className="action-tile"
                  onClick={() => setActiveTab("help")}
                >
                  <div className="tile-icon tile-icon-warn">
                    <IconClock size={22} />
                  </div>
                  <div className="tile-body">
                    <p className="tile-title">My Help Requests</p>
                    <p className="tile-desc">
                      {activeRequestsCount === 0
                        ? "No waiting requests right now"
                        : `${activeRequestsCount} request${activeRequestsCount > 1 ? "s" : ""} in progress`}
                    </p>
                  </div>
                  <span className="tile-chevron">
                    <IconChevronRight />
                  </span>
                </button>
              </div>
            </div>

            {/* Gentle Daily Check-In */}
            <section className="panel stagger-3">
              <p className="section-label">Daily Check-In</p>
              <h3 className="card-title">How are you feeling today?</h3>
              <p className="card-text" style={{ marginBottom: 14 }}>
                Let your family know with one tap.
              </p>

              {checkInStatus === "fine" ? (
                <div className="panel-ok notice-enter">
                  <div className="alert-title-row">
                    <IconCheck size={18} />
                    <span>Checked in — Doing well</span>
                  </div>
                  <p className="alert-body">
                    Thank you. Your daily check-in is recorded here.
                  </p>
                </div>
              ) : checkInStatus === "need_check" ? (
                <div className="panel-warn notice-enter">
                  <div className="alert-title-row">
                    <IconAlert size={18} />
                    <span>Family check-in requested</span>
                  </div>
                  <p className="alert-body">
                    Use <strong>Ask for Help</strong> if you need someone right away, or call Rohan below.
                  </p>
                </div>
              ) : (
                <div className="btn-row">
                  <button
                    type="button"
                    className="btn btn-calm"
                    onClick={() => setCheckInStatus("fine")}
                  >
                    <IconCheck size={18} />
                    I am fine
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setCheckInStatus("need_check")}
                  >
                    Check on me
                  </button>
                </div>
              )}
            </section>
          </>
        )}

        {/* ==================== GET HELP TAB ==================== */}
        {activeTab === "help" && (
          <>
            <div>
              <h1 className="page-heading">Get Help</h1>
              <p className="page-lead">
                Tap a common need or write what you need in your own words.
              </p>
            </div>

            {createdBanner && (
              <div className="panel-ok notice-enter" role="status">
                <div className="alert-title-row">
                  <IconCheck size={18} />
                  <span>Request Sent</span>
                </div>
                <p className="alert-body">{createdBanner}</p>
              </div>
            )}

            {!draft ? (
              <form className="panel notice-enter" onSubmit={handleCheckDraft}>
                <p className="section-label">1. Choose or write your request</p>
                <div className="chip-grid" style={{ marginBottom: 16 }}>
                  {QUICK_HELP_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const isActive = selectedCategory === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        className={`choice-btn ${isActive ? "active" : ""}`}
                        onClick={() => {
                          setSelectedCategory(opt.id);
                          setRequestText(opt.prompt);
                          setRequestError("");
                        }}
                      >
                        <Icon size={20} />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>

                {selectedCategory === "Medicines" && (
                  <div className="shortcut-card notice-enter">
                    <p className="shortcut-card-text">
                      <strong>Test Pharmacy (Demo — no real medicines ordered)</strong> — pick a trusted test pharmacy directly from your daily medicine list.
                    </p>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ minHeight: 48 }}
                      onClick={openPharmacyOrderFlow}
                    >
                      <IconStore size={18} />
                      Or order from a Test Pharmacy
                    </button>
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label" htmlFor="help-input">
                    What do you need help with?
                  </label>
                  <textarea
                    id="help-input"
                    className="form-textarea"
                    placeholder="Example: I need an auto to go to the hospital."
                    value={requestText}
                    onChange={(e) => {
                      setRequestText(e.target.value);
                      setRequestError("");
                    }}
                  />
                </div>

                <div className="permission-box" style={{ marginBottom: 14 }}>
                  <span style={{ color: "var(--blue-700)", flexShrink: 0, marginTop: 2 }}>
                    <IconMic size={18} />
                  </span>
                  <span>
                    Voice button will be connected in the Voice step — please type your request for now.
                  </span>
                </div>

                {requestError && (
                  <div className="panel-alert" style={{ marginBottom: 14 }}>
                    <p className="alert-body">{requestError}</p>
                  </div>
                )}

                <button type="submit" className="btn btn-primary">
                  Continue & Check Details
                </button>
              </form>
            ) : (
              <form className="panel notice-enter" onSubmit={handleConfirmRequest}>
                <p className="section-label">2. Please check these details</p>
                <h2 className="card-title" style={{ marginBottom: 4 }}>
                  {draft.category} Request
                </h2>
                <p className="card-text" style={{ marginBottom: 16 }}>
                  “{draft.description}”
                </p>

                <div className="form-group">
                  <label className="form-label" htmlFor="dest-input">
                    {draft.needsDestination
                      ? "Which hospital or place do you want to go to?"
                      : "Location / Destination"}
                  </label>
                  <input
                    id="dest-input"
                    className="form-input"
                    type="text"
                    placeholder="Example: City Hospital, Dadar"
                    value={destinationInput}
                    onChange={(e) => {
                      setDestinationInput(e.target.value);
                      setRequestError("");
                    }}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="time-input">
                    What time do you need this?
                  </label>
                  <input
                    id="time-input"
                    className="form-input"
                    type="text"
                    placeholder="Example: Today at 4:00 PM"
                    value={timeInput}
                    onChange={(e) => {
                      setTimeInput(e.target.value);
                      setRequestError("");
                    }}
                  />
                </div>

                {requestError && (
                  <div className="panel-alert" style={{ marginBottom: 14 }}>
                    <p className="alert-body">{requestError}</p>
                  </div>
                )}

                <div className="btn-row">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setDraft(null);
                      setRequestError("");
                    }}
                  >
                    Go Back
                  </button>
                  <button type="submit" className="btn btn-primary">
                    Confirm & Send
                  </button>
                </div>
              </form>
            )}

            {/* Simple Status List */}
            <div>
              <p className="section-label">Your Recent Requests</p>
              <section className="panel-tight">
                {requests.map((req) => {
                  const status = STATUS_META[req.status] || STATUS_META.pending;
                  return (
                    <div key={req.id} className="list-item">
                      <div className="item-header">
                        <p className="item-title">{req.title}</p>
                        <span className={`badge ${status.cls}`}>{status.label}</span>
                      </div>
                      <p className="item-sub tabular">
                        {req.destination} · {req.preferredTime}
                      </p>
                      <p className="item-note">{req.statusNote}</p>
                    </div>
                  );
                })}
              </section>
            </div>
          </>
        )}

        {/* ==================== MEDICAL HISTORY TAB ==================== */}
        {activeTab === "medical" && (
          <>
            <div>
              <h1 className="page-heading">My Medical History</h1>
              <p className="page-lead">
                Keep this ready for hospital visits or emergencies.
              </p>
            </div>

            {/* Key Quick Facts */}
            <section className="panel">
              <div className="info-grid" style={{ marginBottom: 14 }}>
                <div className="stat-box">
                  <p className="stat-label">Blood Group</p>
                  <p className="stat-value">{MEDICAL_PROFILE.bloodGroup}</p>
                </div>
                <div className="stat-box">
                  <p className="stat-label">Age / Weight</p>
                  <p className="stat-value tabular">
                    {MEDICAL_PROFILE.age} yrs · {MEDICAL_PROFILE.weight}
                  </p>
                </div>
              </div>

              <div className="stat-box" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                <div>
                  <p className="stat-label">Primary Doctor</p>
                  <p className="stat-value" style={{ fontSize: "1.02rem" }}>
                    {MEDICAL_PROFILE.primaryDoctor}
                  </p>
                  <p className="item-note" style={{ marginTop: 2 }}>
                    {MEDICAL_PROFILE.clinicName}
                  </p>
                </div>
                <a
                  href={`tel:${MEDICAL_PROFILE.doctorPhone.replace(/\s+/g, "")}`}
                  className="btn btn-secondary btn-compact"
                >
                  <IconPhone size={16} />
                  Call
                </a>
              </div>
            </section>

            {/* Allergies — High Visibility */}
            <section className="panel-alert" aria-label="Allergies">
              <div className="alert-title-row">
                <IconAlert size={20} />
                <span>Important Allergies</span>
              </div>
              <ul style={{ margin: "6px 0 0", paddingLeft: 20, fontSize: "1rem", fontWeight: 600 }}>
                {MEDICAL_PROFILE.allergies.map((item) => (
                  <li key={item} style={{ marginBottom: 4 }}>
                    {item}
                  </li>
                ))}
              </ul>
            </section>

            {/* Daily Medicines */}
            <div ref={pharmacySectionRef}>
              <p className="section-label">Daily Medicines</p>
              <section className="panel-tight">
                {MEDICAL_PROFILE.medicines.map((med) => (
                  <div key={med.name} className="list-item">
                    <div className="item-header">
                      <p className="item-title">{med.name}</p>
                      <span className="badge badge-blue">{med.purpose}</span>
                    </div>
                    <p className="item-sub">{med.schedule}</p>
                  </div>
                ))}
              </section>

              {!showPharmacyPanel ? (
                <div style={{ marginTop: 12 }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setShowPharmacyPanel(true)}
                  >
                    <IconStore size={20} />
                    Order from Test Pharmacy
                  </button>
                  <p className="form-hint" style={{ marginTop: 8, textAlign: "center" }}>
                    Test Pharmacy (Demo — no real medicines ordered)
                  </p>
                </div>
              ) : (
                <div style={{ marginTop: 12 }}>
                  <PharmacyOrderPanel
                    pharmacies={pharmacies}
                    isOffline={pharmacyOffline}
                    onPlaceOrder={onPlacePharmacyOrder}
                    onClose={() => setShowPharmacyPanel(false)}
                  />
                </div>
              )}

              {!showPharmacyPanel && pharmacyOrders.length > 0 && (
                <section className="panel-tight notice-enter" style={{ marginTop: 12 }} aria-label="Recent Test Pharmacy Orders">
                  {pharmacyOrders.map((order) => (
                    <div key={order.id} className="list-item">
                      <div className="item-header">
                        <p className="item-title" style={{ fontSize: "0.97rem" }}>
                          {order.pharmacy_name}
                        </p>
                        <span className="badge badge-blue">
                          {PHARMACY_STATUS_LABELS[order.status] || order.status}
                        </span>
                      </div>
                      <p className="item-sub" style={{ fontSize: "0.9rem" }}>
                        {order.fulfillment === "pickup" ? "Caregiver Pickup" : "Home Delivery"} · {order.medicines.length} medicine{order.medicines.length !== 1 ? "s" : ""}
                      </p>
                      <p className="item-note">
                        Test Pharmacy (Demo — no real medicines ordered)
                      </p>
                    </div>
                  ))}
                </section>
              )}
            </div>

            {/* Health Conditions */}
            <div>
              <p className="section-label">Health Conditions</p>
              <section className="panel-tight">
                {MEDICAL_PROFILE.conditions.map((cond) => (
                  <div key={cond.name} className="list-item">
                    <div className="item-header">
                      <p className="item-title">{cond.name}</p>
                      <span className="badge badge-ok tabular">Since {cond.since}</span>
                    </div>
                    <p className="item-sub">{cond.note}</p>
                  </div>
                ))}
              </section>
            </div>

            {/* Recent Hospital / Clinic Visits */}
            <div>
              <p className="section-label">Recent Visits</p>
              <section className="panel-tight">
                {MEDICAL_PROFILE.recentVisits.map((visit) => (
                  <div key={visit.date} className="list-item">
                    <p className="item-title">{visit.place}</p>
                    <p className="item-note tabular" style={{ marginTop: 2, fontWeight: 600 }}>
                      {visit.date}
                    </p>
                    <p className="item-sub">{visit.summary}</p>
                  </div>
                ))}
              </section>
            </div>

            <p className="footnote">
              Sample health record shown for preview. Always follow your doctor’s latest prescription.
            </p>
          </>
        )}

        {/* ==================== AUTHORISED PEOPLE TAB ==================== */}
        {activeTab === "people" && (
          <>
            <div>
              <h1 className="page-heading">Authorised People</h1>
              <p className="page-lead">
                Only the people listed below can see your requests or help coordinate your care.
              </p>
            </div>

            <section className="panel-tight">
              {authorisedPeople.map((person) => (
                <div key={person.id} className="person-card">
                  <div className="person-top">
                    <div
                      className={`avatar avatar-circle ${person.primary ? "avatar-solid" : ""}`}
                    >
                      {person.initials}
                    </div>
                    <div className="person-info">
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <p className="row-title">{person.name}</p>
                        {person.primary && <span className="badge badge-blue">Primary</span>}
                      </div>
                      <p className="row-meta">
                        {person.relation} · {person.role}
                      </p>
                      <p className="row-meta tabular" style={{ fontWeight: 600, color: "var(--ink-700)" }}>
                        {person.phone}
                      </p>
                    </div>
                  </div>

                  <div className="permission-box">
                    <span style={{ color: "var(--ok-ink)", flexShrink: 0, marginTop: 2 }}>
                      <IconShield size={18} />
                    </span>
                    <span>{person.permissions}</span>
                  </div>

                  <a
                    href={`tel:${person.phone.replace(/\s+/g, "")}`}
                    className="btn btn-secondary"
                    style={{ minHeight: 46 }}
                  >
                    <IconPhone size={18} />
                    Call {person.name.split(" ")[0]}
                  </a>
                </div>
              ))}
            </section>

            {!showAddPerson ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setShowAddPerson(true)}
              >
                <IconPlus size={20} />
                Add a Trusted Person
              </button>
            ) : (
              <form className="panel notice-enter" onSubmit={handleAddPerson}>
                <h2 className="card-title" style={{ marginBottom: 12 }}>
                  Add a Trusted Person
                </h2>

                <div className="form-group">
                  <label className="form-label" htmlFor="person-name">
                    Full Name
                  </label>
                  <input
                    id="person-name"
                    className="form-input"
                    type="text"
                    placeholder="Example: Sunita Joshi"
                    value={newPersonName}
                    onChange={(e) => {
                      setNewPersonName(e.target.value);
                      setPersonError("");
                    }}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="person-rel">
                    Relationship
                  </label>
                  <input
                    id="person-rel"
                    className="form-input"
                    type="text"
                    placeholder="Example: Sister or Neighbour"
                    value={newPersonRelation}
                    onChange={(e) => {
                      setNewPersonRelation(e.target.value);
                      setPersonError("");
                    }}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="person-phone">
                    Phone Number
                  </label>
                  <input
                    id="person-phone"
                    className="form-input tabular"
                    type="tel"
                    placeholder="+91 98200 00000"
                    value={newPersonPhone}
                    onChange={(e) => {
                      setNewPersonPhone(e.target.value);
                      setPersonError("");
                    }}
                  />
                </div>

                {personError && (
                  <div className="panel-alert" style={{ marginBottom: 14 }}>
                    <p className="alert-body">{personError}</p>
                  </div>
                )}

                <div className="btn-row">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setShowAddPerson(false);
                      setPersonError("");
                    }}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn btn-primary">
                    Save Person
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </main>

      {/* Fixed Bottom Navigation — clear icons + readable text labels */}
      <nav className="bottom-nav" aria-label="Main navigation">
        <button
          type="button"
          className={`bottom-nav-btn ${activeTab === "home" ? "active" : ""}`}
          onClick={() => setActiveTab("home")}
        >
          <IconHome size={22} />
          <span>Home</span>
        </button>

        <button
          type="button"
          className={`bottom-nav-btn ${activeTab === "help" ? "active" : ""}`}
          onClick={() => setActiveTab("help")}
        >
          <IconHelp size={22} />
          {activeRequestsCount > 0 && (
            <span className="nav-count tabular">{activeRequestsCount}</span>
          )}
          <span>Get Help</span>
        </button>

        <button
          type="button"
          className={`bottom-nav-btn ${activeTab === "medical" ? "active" : ""}`}
          onClick={() => setActiveTab("medical")}
        >
          <IconMedical size={22} />
          <span>Medical</span>
        </button>

        <button
          type="button"
          className={`bottom-nav-btn ${activeTab === "people" ? "active" : ""}`}
          onClick={() => setActiveTab("people")}
        >
          <IconPeople size={22} />
          <span>People</span>
        </button>
      </nav>
    </>
  );
}
