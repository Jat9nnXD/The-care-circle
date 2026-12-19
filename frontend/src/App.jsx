import { useCallback, useEffect, useRef, useState } from "react";
import AppShell from "./components/AppShell";
import LoginPage from "./pages/LoginPage";
import OlderAdultView from "./components/OlderAdultView";
import FamilyView from "./components/FamilyView";
import CaregiverView from "./components/CaregiverView";
import CareMedicationView from "./components/CareMedicationView";
import SearchView from "./components/SearchView";
import AppointmentsView from "./components/AppointmentsView";
import TalkToCareCircleView from "./components/TalkToCareCircleView";
import {
  IconAlert,
  IconBell,
  IconCalendar,
  IconHome,
  IconMedical,
  IconMic,
  IconSearch,
} from "./components/Icons";
import {
  addAuthorisedPerson,
  analyzeCareRequest,
  assignCaregiver,
  checkAppointmentReminders,
  checkMissedMedications,
  createAppointment,
  createCareRequest,
  createCheckIn,
  createMedication,
  createPharmacyOrder,
  deleteAppointment,
  deleteAuthorisedPerson,
  deleteMedication,
  escalateCareRequest,
  fetchAppointments,
  fetchAuthorisedPeople,
  fetchCheckIns,
  fetchCurrentUser,
  fetchMedicalHistory,
  fetchMedicationLogs,
  fetchMedications,
  fetchNotifications,
  fetchPharmacies,
  fetchPharmacyOrders,
  fetchRequests,
  logMedication,
  logoutUser,
  markAllNotificationsRead,
  markNotificationRead,
  runAutomationChecks,
  runEscalationCheck,
  sendAssistantChat,
  setAuthToken,
  triggerEmergencySos,
  updateAppointment,
  updateCareRequestStatus,
  updatePharmacyOrderStatus,
} from "./api";
import {
  INITIAL_AUTHORISED_PEOPLE,
  INITIAL_REQUESTS,
  MEDICAL_PROFILE,
  MOCK_PHARMACIES,
} from "./data/mockData";
import { normalizeMedical, normalizeRequest } from "./utils/format";

const NEXT_ORDER_STATUS = {
  sent: "confirmed",
  confirmed: "preparing",
  preparing: "ready",
  ready: "delivered",
};

const DEFAULT_TAB = {
  older_adult: "home",
  family: "home",
  caregiver: "home",
};

function buildSimulationNote(nextStatus, fulfillment) {
  switch (nextStatus) {
    case "confirmed":
      return "Test pharmacy confirmed your order.";
    case "preparing":
      return "Test pharmacy is preparing your medicines.";
    case "ready":
      return fulfillment === "pickup"
        ? "Ready for caregiver pickup at the test pharmacy."
        : "Ready for delivery from the test pharmacy.";
    case "delivered":
      return "Order marked delivered (demo — no real medicines delivered).";
    default:
      return "Order status updated (demo).";
  }
}

function localAnalyzeFallback(payload) {
  const text = (payload.text || "").trim();
  const lower = text.toLowerCase();
  const isTransport =
    payload.preferred_category === "Transport" ||
    lower.includes("auto") ||
    lower.includes("hospital") ||
    lower.includes("cab");
  const missing = [];
  const questions = [];
  if (isTransport && !lower.includes("city hospital")) {
    missing.push("destination");
    questions.push("Which hospital or place would you like to go to?");
  }
  if (!/\b\d{1,2}(?::\d{2})?\s*(?:am|pm)\b/i.test(text)) {
    missing.push("preferred_time");
    questions.push("What time would you like help?");
  }
  return {
    intent: isTransport ? "transport_assistance" : "general_help",
    category: isTransport ? "Transport" : payload.preferred_category || "General Help",
    description: text,
    destination: lower.includes("city hospital") ? "City Hospital" : null,
    preferred_time: null,
    urgency: isTransport ? "Important" : "Normal",
    missing_fields: missing,
    clarification_questions: questions,
    ready_to_confirm: missing.length === 0,
    confirmation_summary: `Please confirm your ${isTransport ? "Transport" : "Help"} request before sending.`,
    source: "fallback",
    booking_disclaimer:
      "Note: The Care Circle coordinates help with your family and caregivers. It does not automatically book an Ola, Uber, or Rapido ride.",
  };
}

const SESSION_AUTH_KEY = "care_circle_auth_session";

function readStoredSession() {
  try {
    const raw = sessionStorage.getItem(SESSION_AUTH_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed?.token && parsed?.user) {
      setAuthToken(parsed.token);
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export default function App() {
  const initialSession = readStoredSession();
  const [user, setUser] = useState(() => initialSession?.user || null);
  const [activeTab, setActiveTab] = useState("home");
  const [olderAdultSubTab, setOlderAdultSubTab] = useState("home");
  const activePatientId = user?.role === "older_adult" ? user.id : "older_adult";

  const [apiOnline, setApiOnline] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  const [medical, setMedical] = useState(() => normalizeMedical(MEDICAL_PROFILE));
  const [requests, setRequests] = useState(() => INITIAL_REQUESTS.map(normalizeRequest));
  const [authorisedPeople, setAuthorisedPeople] = useState(INITIAL_AUTHORISED_PEOPLE);
  const [checkIns, setCheckIns] = useState([]);
  const [notificationsByRole, setNotificationsByRole] = useState({
    older_adult: [],
    family: [],
    caregiver: [],
  });
  const [pharmacies, setPharmacies] = useState(MOCK_PHARMACIES);
  const [pharmacyOrders, setPharmacyOrders] = useState([]);
  const [medications, setMedications] = useState([]);
  const [medicationLogs, setMedicationLogs] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [browserNotifPerm, setBrowserNotifPerm] = useState(() =>
    typeof window !== "undefined" && "Notification" in window
      ? window.Notification.permission
      : "unsupported"
  );
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [pharmacyOrderErrors, setPharmacyOrderErrors] = useState({});
  const [sosBusy, setSosBusy] = useState(false);
  const [sosStatus, setSosStatus] = useState("");
  const syncInFlightRef = useRef(null);
  const lastAutoCheckRef = useRef(0);

  const syncAll = useCallback(async ({ quiet = false } = {}) => {
    if (syncInFlightRef.current) {
      return syncInFlightRef.current;
    }

    if (!quiet) setRefreshing(true);
    const run = (async () => {
      try {
        const [
          medRes,
          reqRes,
          peopleRes,
          checkRes,
          pharmRes,
          orderRes,
          medsRes,
          medLogsRes,
          apptRes,
          nOld,
          nFam,
          nCare,
        ] = await Promise.all([
          fetchMedicalHistory(activePatientId),
          fetchRequests(),
          fetchAuthorisedPeople(),
          fetchCheckIns(),
          fetchPharmacies(),
          fetchPharmacyOrders(),
          fetchMedications(activePatientId),
          fetchMedicationLogs(activePatientId),
          fetchAppointments(activePatientId),
          fetchNotifications("older_adult"),
          fetchNotifications("family"),
          fetchNotifications("caregiver"),
        ]);

        setMedical(normalizeMedical(medRes));
        setRequests(Array.isArray(reqRes) ? reqRes.map(normalizeRequest) : []);
        setAuthorisedPeople(Array.isArray(peopleRes) ? peopleRes : []);
        setCheckIns(Array.isArray(checkRes) ? checkRes : []);
        if (Array.isArray(pharmRes) && pharmRes.length > 0) setPharmacies(pharmRes);
        setPharmacyOrders(Array.isArray(orderRes) ? orderRes : []);
        setMedications(Array.isArray(medsRes) ? medsRes : []);
        setMedicationLogs(Array.isArray(medLogsRes) ? medLogsRes : []);
        setAppointments(Array.isArray(apptRes) ? apptRes : []);
        setNotificationsByRole({
          older_adult: Array.isArray(nOld) ? nOld : [],
          family: Array.isArray(nFam) ? nFam : [],
          caregiver: Array.isArray(nCare) ? nCare : [],
        });
        setLastSyncedAt(new Date().toISOString());
        setApiOnline(true);
      } catch {
        setApiOnline(false);
      } finally {
        syncInFlightRef.current = null;
        if (!quiet) setRefreshing(false);
      }
    })();

    syncInFlightRef.current = run;
    return run;
  }, [activePatientId]);

  useEffect(() => {
    if (!initialSession?.token) return;
    fetchCurrentUser()
      .then((verifiedUser) => {
        setUser(verifiedUser);
      })
      .catch((err) => {
        if (err?.status === 401) {
          setAuthToken(null);
          setUser(null);
          try {
            sessionStorage.removeItem(SESSION_AUTH_KEY);
          } catch {
            // Ignore storage errors
          }
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!user) return undefined;

    async function runAutoAndSync() {
      const now = Date.now();
      if (now - lastAutoCheckRef.current >= 25000) {
        lastAutoCheckRef.current = now;
        try {
          await runAutomationChecks(activePatientId);
        } catch {
          // Non-fatal: syncAll handles offline status cleanly
        }
      }
      await syncAll({ quiet: true });
    }

    const initialTimer = setTimeout(() => {
      runAutoAndSync();
    }, 0);

    const interval = setInterval(() => {
      if (!document.hidden) {
        runAutoAndSync();
      }
    }, 8000);

    function handleVisibilityChange() {
      if (!document.hidden) {
        runAutoAndSync();
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [syncAll, user, activePatientId]);

  function handleLogin(sessionOrProfile) {
    const loggedInUser = sessionOrProfile?.user || sessionOrProfile;
    const token = sessionOrProfile?.token || null;
    if (token) {
      setAuthToken(token);
      try {
        sessionStorage.setItem(SESSION_AUTH_KEY, JSON.stringify({ token, user: loggedInUser }));
      } catch {
        // Ignore storage quota errors
      }
    }
    setUser(loggedInUser);
    setActiveTab(DEFAULT_TAB[loggedInUser.role] || "home");
    setOlderAdultSubTab("home");
    syncAll({ quiet: true });
  }

  function handleLogout() {
    logoutUser().catch(() => {
      // Ignore logout network error
    });
    setAuthToken(null);
    setUser(null);
    try {
      sessionStorage.removeItem(SESSION_AUTH_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  /* ---------- Actions wired to live FastAPI backend ---------- */
  async function handleAnalyzeRequest(payload) {
    try {
      const result = await analyzeCareRequest(payload);
      setApiOnline(true);
      return result;
    } catch (error) {
      if (error?.status) throw error;
      setApiOnline(false);
      return localAnalyzeFallback(payload);
    }
  }

  async function handleCreateRequest(payload) {
    let created;
    const scopedPayload = { ...payload, patient_id: activePatientId };
    try {
      created = normalizeRequest(await createCareRequest(scopedPayload));
      setApiOnline(true);
      setRequests((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
    } catch (error) {
      if (error?.status) throw error;
      setApiOnline(false);
      const localReq = normalizeRequest({
        id: `demo-req-${Date.now()}`,
        ...scopedPayload,
        status: "pending",
        assigned_to: "Not assigned yet",
        created_at: new Date().toISOString(),
        status_note: "Saved locally (backend offline).",
      });
      setRequests((prev) => [localReq, ...prev]);
      return localReq;
    }
    syncAll({ quiet: true });
    return created;
  }

  async function handleAssignCaregiver(requestId, personId) {
    try {
      const updated = normalizeRequest(await assignCaregiver(requestId, { person_id: personId }));
      setApiOnline(true);
      setRequests((prev) => prev.map((item) => (item.id === requestId ? updated : item)));
    } catch (error) {
      if (error?.status) throw error;
      setApiOnline(false);
      throw new Error("Backend is offline — reconnect to assign a caregiver.");
    }
    syncAll({ quiet: true });
  }

  async function handleCaregiverAction(requestId, payload) {
    try {
      const updated = normalizeRequest(await updateCareRequestStatus(requestId, payload));
      setApiOnline(true);
      setRequests((prev) => prev.map((item) => (item.id === requestId ? updated : item)));
    } catch (error) {
      if (error?.status) throw error;
      setApiOnline(false);
      throw new Error("Backend is offline — reconnect to update this task.");
    }
    syncAll({ quiet: true });
  }

  async function handleEscalateRequest(requestId, reason) {
    try {
      const updated = normalizeRequest(await escalateCareRequest(requestId, { reason }));
      setApiOnline(true);
      setRequests((prev) => prev.map((item) => (item.id === requestId ? updated : item)));
    } catch (error) {
      if (error?.status) throw error;
      setApiOnline(false);
      throw new Error("Backend is offline — reconnect to escalate this request.");
    }
    syncAll({ quiet: true });
  }

  async function handleRunEscalationCheck(timeoutMinutes = 2) {
    let escalated;
    try {
      escalated = await runEscalationCheck(timeoutMinutes);
      setApiOnline(true);
    } catch (error) {
      if (error?.status) throw error;
      setApiOnline(false);
      throw new Error("Backend is offline — reconnect to run an escalation check.");
    }
    await syncAll({ quiet: true });
    return escalated;
  }

  async function handleCreateCheckIn(payload) {
    const scopedPayload = { ...payload, patient_id: activePatientId };
    try {
      const created = await createCheckIn(scopedPayload);
      setApiOnline(true);
      setCheckIns((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
    } catch (error) {
      if (error?.status) throw error;
      setApiOnline(false);
      setCheckIns((prev) => [
        {
          id: `demo-chk-${Date.now()}`,
          patient_id: activePatientId,
          patient_name: user?.name || "Asha Mehta",
          state: payload.state,
          note: payload.state === "fine" ? "I am feeling fine today." : "I would like someone to check on me.",
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
      return;
    }
    syncAll({ quiet: true });
  }

  async function handleMarkNotificationRead(notificationId) {
    try {
      await markNotificationRead(notificationId);
      setApiOnline(true);
      setNotificationsByRole((prev) => {
        const next = { ...prev };
        for (const roleKey of Object.keys(next)) {
          next[roleKey] = next[roleKey].map((n) =>
            n.id === notificationId ? { ...n, read: true } : n
          );
        }
        return next;
      });
    } catch (error) {
      if (error?.status) throw error;
      setApiOnline(false);
      setNotificationsByRole((prev) => {
        const next = { ...prev };
        for (const roleKey of Object.keys(next)) {
          next[roleKey] = next[roleKey].map((n) =>
            n.id === notificationId ? { ...n, read: true } : n
          );
        }
        return next;
      });
      return;
    }
    syncAll({ quiet: true });
  }

  async function handleMarkAllNotificationsRead(role) {
    const unread = (notificationsByRole[role] || []).filter((n) => !n.read);
    if (unread.length === 0) return;

    try {
      await markAllNotificationsRead(role);
      setApiOnline(true);
      setNotificationsByRole((prev) => ({
        ...prev,
        [role]: (prev[role] || []).map((item) => ({ ...item, read: true })),
      }));
    } catch (error) {
      if (error?.status) throw error;
      setApiOnline(false);
      setNotificationsByRole((prev) => ({
        ...prev,
        [role]: (prev[role] || []).map((item) => ({ ...item, read: true })),
      }));
      return;
    }

    syncAll({ quiet: true });
  }

  async function handleAddAuthorisedPerson(payload) {
    try {
      const created = await addAuthorisedPerson(payload);
      setApiOnline(true);
      setAuthorisedPeople((prev) => [...prev, created]);
    } catch (error) {
      if (error?.status) throw error;
      setApiOnline(false);
      throw new Error("Backend is offline — reconnect to save a trusted person.");
    }
    syncAll({ quiet: true });
  }

  async function handleDeleteAuthorisedPerson(personId) {
    try {
      await deleteAuthorisedPerson(personId);
      setApiOnline(true);
      setAuthorisedPeople((prev) => prev.filter((item) => item.id !== personId));
    } catch (error) {
      if (error?.status) throw error;
      setApiOnline(false);
      throw new Error("Backend is offline — reconnect to remove this trusted person.");
    }
    syncAll({ quiet: true });
  }

  async function handlePlacePharmacyOrder(payload) {
    try {
      const created = await createPharmacyOrder(payload);
      setPharmacyOrders((prev) => [created, ...prev]);
      setApiOnline(true);
      syncAll({ quiet: true });
      return { order: created, offlineFallback: false };
    } catch (error) {
      if (error?.status) throw error;
      const matched = pharmacies.find((p) => p.id === payload.pharmacy_id);
      const nowIso = new Date().toISOString();
      const localOrder = {
        id: `demo-order-${Date.now()}`,
        patient_id: payload.patient_id || "older_adult",
        pharmacy_id: payload.pharmacy_id,
        pharmacy_name: matched?.name || "Test Partner Pharmacy",
        medicines: payload.medicines,
        fulfillment: payload.fulfillment,
        status: "sent",
        notes: payload.notes || "",
        is_test_order: true,
        status_note: "Saved locally (offline demo — no real medicines ordered).",
        created_at: nowIso,
        updated_at: nowIso,
      };
      setPharmacyOrders((prev) => [localOrder, ...prev]);
      setApiOnline(false);
      return { order: localOrder, offlineFallback: true };
    }
  }

  async function handleAdvancePharmacyOrder(order) {
    const nextStatus = NEXT_ORDER_STATUS[order.status];
    if (!nextStatus) return;

    const note = buildSimulationNote(nextStatus, order.fulfillment);
    setUpdatingOrderId(order.id);
    setPharmacyOrderErrors((prev) => {
      if (!prev[order.id]) return prev;
      const next = { ...prev };
      delete next[order.id];
      return next;
    });

    const applyLocal = () => {
      const nowIso = new Date().toISOString();
      setPharmacyOrders((prev) =>
        prev.map((item) =>
          item.id === order.id
            ? {
                ...item,
                status: nextStatus,
                status_note: `${note} (offline demo simulation)`,
                updated_at: nowIso,
              }
            : item
        )
      );
    };

    try {
      if (typeof order.id === "string" && order.id.startsWith("demo-order-")) {
        applyLocal();
        return;
      }
      const updated = await updatePharmacyOrderStatus(order.id, { status: nextStatus, note });
      setPharmacyOrders((prev) => prev.map((item) => (item.id === order.id ? updated : item)));
      setApiOnline(true);
      syncAll({ quiet: true });
    } catch (error) {
      if (error?.status) {
        setPharmacyOrderErrors((prev) => ({
          ...prev,
          [order.id]: error.message || "Could not update order status.",
        }));
        return;
      }
      applyLocal();
      setApiOnline(false);
    } finally {
      setUpdatingOrderId(null);
    }
  }

  /* ---------- Phase 2: Medications, Appointments & Assistant Handlers ---------- */
  async function handleLogMedication(medId, payload) {
    const logged = await logMedication(medId, payload);
    setApiOnline(true);
    await syncAll({ quiet: true });
    return logged;
  }

  async function handleCreateMedication(payload) {
    const created = await createMedication({ ...payload, patient_id: activePatientId });
    setApiOnline(true);
    await syncAll({ quiet: true });
    return created;
  }

  async function handleDeleteMedication(medId) {
    await deleteMedication(medId);
    setApiOnline(true);
    await syncAll({ quiet: true });
  }

  async function handleCheckMissedMedications() {
    const missed = await checkMissedMedications(activePatientId);
    setApiOnline(true);
    await syncAll({ quiet: true });
    return missed;
  }

  async function handleCreateAppointment(payload) {
    const created = await createAppointment({ ...payload, patient_id: activePatientId });
    setApiOnline(true);
    await syncAll({ quiet: true });
    return created;
  }

  async function handleUpdateAppointment(appointmentId, payload) {
    const updated = await updateAppointment(appointmentId, payload);
    setApiOnline(true);
    await syncAll({ quiet: true });
    return updated;
  }

  async function handleDeleteAppointment(appointmentId) {
    await deleteAppointment(appointmentId);
    setApiOnline(true);
    await syncAll({ quiet: true });
  }

  async function handleCheckAppointmentReminders() {
    const reminded = await checkAppointmentReminders(activePatientId);
    setApiOnline(true);
    await syncAll({ quiet: true });
    return reminded;
  }

  async function handleSendAssistantChat(payload) {
    const result = await sendAssistantChat({ ...payload, patient_id: activePatientId });
    setApiOnline(true);
    if (result?.escalated) {
      syncAll({ quiet: true });
    }
    return result;
  }

  async function handleEnableBrowserNotifications() {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const perm = await window.Notification.requestPermission();
    setBrowserNotifPerm(perm);
    if (perm === "granted") {
      new window.Notification("Care Circle Reminders Enabled", {
        body: "You will receive browser alerts for due medications and appointments.",
      });
    }
  }

  async function handleTriggerSos() {
    setSosBusy(true);
    setSosStatus("");
    try {
      const req = await triggerEmergencySos(
        activePatientId,
        `1-Tap Emergency SOS triggered by ${user?.name || "Senior Citizen"}.`
      );
      setSosStatus(
        req.status === "escalated"
          ? `SOS escalated directly to ${req.escalated_to} (Simulated Demo Alert). Call 112 / 108 in a medical emergency.`
          : `SOS alert sent to ${req.assigned_to} (Simulated Demo Alert). If declined or unanswered, AI escalates to family.`
      );
      await syncAll({ quiet: true });
    } catch (err) {
      setSosStatus(err?.message || "Could not send SOS alert. Please call 112 or family directly.");
    } finally {
      setSosBusy(false);
    }
  }

  if (!user) {
    return <LoginPage onLogin={handleLogin} />;
  }

  const pendingMedCount = medications.filter((m) => m.today_status !== "taken").length;
  const upcomingApptCount = appointments.filter((a) => a.status === "upcoming").length;
  const escalatedCount = requests.filter((r) => r.status === "escalated").length;
  const activeCaregiverCount = requests.filter((r) => r.status === "assigned" || r.status === "pending" || r.status === "escalated").length;

  const roleHomeBadge =
    user.id === "family"
      ? escalatedCount
      : user.id === "caregiver"
        ? activeCaregiverCount
        : 0;

  // Exact 5 primary navigation options in required order:
  // 1. HOME, 2. CARE / MEDICATION, 3. SEARCH (middle), 4. APPOINTMENTS, 5. TALK TO CARE CIRCLE (prominent last)
  const navItems = [
    {
      id: "home",
      label: "Home",
      shortLabel: "Home",
      title: `${user.role_label || user.roleLabel || "Care Circle"} Home`,
      icon: IconHome,
      badge: roleHomeBadge,
      badgeAlert: user.id === "family" && escalatedCount > 0,
    },
    {
      id: "medications",
      label: "Care / Medication",
      shortLabel: "Care",
      title: "Care & Medication",
      icon: IconMedical,
      badge: pendingMedCount,
    },
    {
      id: "search",
      label: "Search",
      shortLabel: "Search",
      title: "Search Care Circle",
      icon: IconSearch,
    },
    {
      id: "appointments",
      label: "Appointments",
      shortLabel: "Visits",
      title: "Doctor Appointments",
      icon: IconCalendar,
      badge: upcomingApptCount,
    },
    {
      id: "assistant",
      label: "Talk to Care Circle",
      shortLabel: "Talk",
      title: "Talk to Care Circle",
      icon: IconMic,
      prominent: true,
    },
  ];

  function handlePrimaryTabChange(nextTab) {
    setActiveTab(nextTab);
    if (nextTab === "home") {
      setOlderAdultSubTab("home");
    }
  }

  function mapLegacyTab(nextTab) {
    if (nextTab === "help") {
      setActiveTab("home");
      setOlderAdultSubTab("help");
      return;
    }
    if (nextTab === "home") {
      setActiveTab("home");
      setOlderAdultSubTab("home");
      return;
    }
    if (["medications", "search", "appointments", "assistant"].includes(nextTab)) {
      setActiveTab(nextTab);
      return;
    }
    if (nextTab === "medical" || nextTab === "people" || nextTab === "pharmacy") {
      setActiveTab("medications");
      return;
    }
    setActiveTab("home");
  }

  return (
    <AppShell
      user={user}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={handlePrimaryTabChange}
      onLogout={handleLogout}
      apiOnline={apiOnline}
      refreshing={refreshing}
      lastSyncedAt={lastSyncedAt}
      onRefresh={() => syncAll({ quiet: false })}
    >
      {/* Autonomous AI Coordination & 1-Tap SOS Strip */}
      {activeTab === "home" && (
        <div
          className="panel"
          style={{
            marginBottom: 14,
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            borderColor: escalatedCount > 0 ? "var(--alert)" : "var(--border)",
          }}
          role="region"
          aria-label="Autonomous AI coordination status"
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <IconAlert size={18} />
            <div>
              <p className="row-title" style={{ margin: 0 }}>
                AI Coordinator Active · {activeCaregiverCount} awaiting response · {escalatedCount} escalated to family
              </p>
              <p className="field-note" style={{ margin: 0 }}>
                Auto-detects missed doses &amp; appointments · Auto-escalates if caregiver declines or times out (Simulated Demo Alerts).
              </p>
            </div>
          </div>
          {user.role === "older_adult" && (
            <button
              type="button"
              className="btn btn-compact"
              style={{
                background: "var(--alert)",
                color: "#ffffff",
                minHeight: 44,
                fontWeight: 650,
              }}
              disabled={sosBusy}
              onClick={handleTriggerSos}
            >
              <IconAlert size={16} />
              <span>{sosBusy ? "Alerting..." : "1-Tap Emergency SOS"}</span>
            </button>
          )}
        </div>
      )}

      {activeTab === "home" && sosStatus && (
        <div className="notice notice-danger" role="alert" style={{ marginBottom: 14 }}>
          <IconAlert size={16} />
          <span>{sosStatus}</span>
        </div>
      )}

      {/* In-app Medication & Appointment Reminder Banner */}
      {activeTab === "home" && (pendingMedCount > 0 || upcomingApptCount > 0) && (
        <div
          className="panel"
          style={{
            marginBottom: 16,
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            borderColor: "var(--brand)",
            background: "var(--bg-accent-tint)",
          }}
          role="region"
          aria-label="In-app care reminders"
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <IconBell size={18} />
            <div>
              <p className="row-title" style={{ margin: 0 }}>
                Today&apos;s Reminders: {pendingMedCount} pending medicine{pendingMedCount === 1 ? "" : "s"} · {upcomingApptCount} upcoming appointment{upcomingApptCount === 1 ? "" : "s"}
              </p>
              <p className="field-note" style={{ margin: 0 }}>
                In-app reminders active{browserNotifPerm === "granted" ? " · Browser notifications enabled" : ""}.
              </p>
            </div>
          </div>
          <div className="row-actions">
            {pendingMedCount > 0 && (
              <button
                type="button"
                className="btn-outline-sm"
                onClick={() => setActiveTab("medications")}
              >
                View Medicines
              </button>
            )}
            {browserNotifPerm === "default" && (
              <button
                type="button"
                className="btn-outline-sm"
                onClick={handleEnableBrowserNotifications}
              >
                Enable Browser Alerts
              </button>
            )}
          </div>
        </div>
      )}

      {activeTab === "home" && user.role === "older_adult" && (
        <OlderAdultView
          user={user}
          activeTab={olderAdultSubTab}
          onTabChange={mapLegacyTab}
          medical={medical}
          requests={requests}
          authorisedPeople={authorisedPeople}
          checkIns={checkIns}
          notifications={notificationsByRole.older_adult}
          pharmacies={pharmacies}
          pharmacyOrders={pharmacyOrders}
          pharmacyOffline={!apiOnline}
          updatingOrderId={updatingOrderId}
          pharmacyOrderErrors={pharmacyOrderErrors}
          onAnalyzeRequest={handleAnalyzeRequest}
          onCreateRequest={handleCreateRequest}
          onCreateCheckIn={handleCreateCheckIn}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllNotificationsRead={() => handleMarkAllNotificationsRead("older_adult")}
          onAddAuthorisedPerson={handleAddAuthorisedPerson}
          onDeleteAuthorisedPerson={handleDeleteAuthorisedPerson}
          onPlacePharmacyOrder={handlePlacePharmacyOrder}
          onAdvancePharmacyOrder={handleAdvancePharmacyOrder}
        />
      )}

      {activeTab === "home" && user.role === "family" && (
        <FamilyView
          user={user}
          activeTab="overview"
          onTabChange={mapLegacyTab}
          medical={medical}
          requests={requests}
          authorisedPeople={authorisedPeople}
          checkIns={checkIns}
          notifications={notificationsByRole.family}
          pharmacies={pharmacies}
          pharmacyOrders={pharmacyOrders}
          updatingOrderId={updatingOrderId}
          pharmacyOrderErrors={pharmacyOrderErrors}
          onAssignCaregiver={handleAssignCaregiver}
          onEscalateRequest={handleEscalateRequest}
          onRunEscalationCheck={handleRunEscalationCheck}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllNotificationsRead={() => handleMarkAllNotificationsRead("family")}
          onAddAuthorisedPerson={handleAddAuthorisedPerson}
          onDeleteAuthorisedPerson={handleDeleteAuthorisedPerson}
          onAdvancePharmacyOrder={handleAdvancePharmacyOrder}
        />
      )}

      {activeTab === "home" && user.role === "caregiver" && (
        <CaregiverView
          user={user}
          activeTab="tasks"
          onTabChange={mapLegacyTab}
          medical={medical}
          requests={requests}
          authorisedPeople={authorisedPeople}
          notifications={notificationsByRole.caregiver}
          pharmacies={pharmacies}
          pharmacyOrders={pharmacyOrders}
          updatingOrderId={updatingOrderId}
          pharmacyOrderErrors={pharmacyOrderErrors}
          onCaregiverAction={handleCaregiverAction}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllNotificationsRead={() => handleMarkAllNotificationsRead("caregiver")}
          onAdvancePharmacyOrder={handleAdvancePharmacyOrder}
        />
      )}

      {activeTab === "medications" && (
        <CareMedicationView
          user={user}
          medical={medical}
          medications={medications}
          medicationLogs={medicationLogs}
          authorisedPeople={authorisedPeople}
          pharmacies={pharmacies}
          pharmacyOrders={pharmacyOrders}
          pharmacyOffline={!apiOnline}
          updatingOrderId={updatingOrderId}
          pharmacyOrderErrors={pharmacyOrderErrors}
          onLogMedication={handleLogMedication}
          onCreateMedication={handleCreateMedication}
          onDeleteMedication={handleDeleteMedication}
          onCheckMissedMedications={handleCheckMissedMedications}
          onAddAuthorisedPerson={handleAddAuthorisedPerson}
          onDeleteAuthorisedPerson={handleDeleteAuthorisedPerson}
          onPlacePharmacyOrder={handlePlacePharmacyOrder}
          onAdvancePharmacyOrder={handleAdvancePharmacyOrder}
        />
      )}

      {activeTab === "search" && (
        <SearchView
          user={user}
          medical={medical}
          medications={medications}
          appointments={appointments}
          requests={requests}
          authorisedPeople={authorisedPeople}
          onNavigate={setActiveTab}
        />
      )}

      {activeTab === "appointments" && (
        <AppointmentsView
          appointments={appointments}
          onCreateAppointment={handleCreateAppointment}
          onUpdateAppointment={handleUpdateAppointment}
          onDeleteAppointment={handleDeleteAppointment}
          onCheckAppointmentReminders={handleCheckAppointmentReminders}
        />
      )}

      {activeTab === "assistant" && (
        <TalkToCareCircleView
          onSendAssistantChat={handleSendAssistantChat}
          onNavigate={setActiveTab}
        />
      )}
    </AppShell>
  );
}
