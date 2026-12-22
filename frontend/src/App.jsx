import { useCallback, useEffect, useRef, useState } from "react";
import AppShell from "./components/layout/AppShell";
import LoginPage from "./pages/LoginPage";
import OlderAdultView from "./components/views/OlderAdultView";
import CaregiverDashboardView from "./components/views/CaregiverDashboardView";
import CareMedicationView from "./components/views/CareMedicationView";
import AppointmentsView from "./components/views/AppointmentsView";
import TalkToCareCircleView from "./components/views/TalkToCareCircleView";
import VoiceAssistantSheet from "./components/voice/VoiceAssistantSheet";
import SearchView from "./components/views/SearchView";
import ProfileView from "./components/views/ProfileView";
import EmergencyView from "./components/views/EmergencyView";
import {
  IconHeart,
  IconHome,
  IconMic,
  IconSearch,
  IconUser,
} from "./components/ui/Icons";
import {
  addAuthorisedPerson,
  analyzeCareRequest,
  assignCaregiver,
  checkAppointmentReminders,
  checkMissedMedications,
  connectWithFamilyCode,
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
  fetchBootstrap,
  fetchCheckIns,
  fetchCurrentUser,
  fetchFamilyLinks,
  fetchMedicalHistory,
  fetchMedicationLogs,
  fetchMedications,
  fetchNotifications,
  fetchPharmacies,
  fetchPharmacyOrders,
  fetchProfiles,
  fetchRequests,
  getEventsStreamUrl,
  logMedication,
  logoutUser,
  markAllNotificationsRead,
  markNotificationRead,
  regenerateFamilyCode,
  runAutomationChecks,
  runEscalationCheck,
  sendAssistantChat,
  sendAssistantVoice,
  setAuthToken,
  setOnUnauthorized,
  triggerEmergencySos,
  updateAppointment,
  updateCareRequestStatus,
  updatePharmacyOrderStatus,
} from "./services/api";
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
      "Note: Care Circle coordinates help with your family and caregivers. It does not automatically book an Ola, Uber, or Rapido ride.",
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
  // Primary 5 tabs: home | health | voice | search | profile
  const [activeTab, setActiveTab] = useState("home");
  // Secondary views: null | "appointments" | "emergency" | "family" | "services"
  const [subView, setSubView] = useState(null);
  const [selectedPatientId, setSelectedPatientId] = useState("older_adult");
  const activePatientId = user?.role === "older_adult" ? user.id : selectedPatientId;
  const [familyLinks, setFamilyLinks] = useState(null);
  const [liveToast, setLiveToast] = useState(null);
  const liveToastTimerRef = useRef(null);

  const [apiOnline, setApiOnline] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  const [profiles, setProfiles] = useState([]);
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
  const [sosResult, setSosResult] = useState(null);
  const [sosError, setSosError] = useState("");
  const [voiceSheetOpen, setVoiceSheetOpen] = useState(false);
  const syncInFlightRef = useRef(null);
  const lastAutoCheckRef = useRef(0);
  const userRef = useRef(user);
  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    setOnUnauthorized(() => {
      setAuthToken(null);
      setUser(null);
      setVoiceSheetOpen(false);
      setSubView(null);
      try {
        sessionStorage.removeItem(SESSION_AUTH_KEY);
      } catch {
        // Ignore storage errors
      }
    });
    return () => setOnUnauthorized(null);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [activeTab, subView]);

  const syncAll = useCallback(
    async ({ quiet = false } = {}) => {
      if (!userRef.current) return null;
      if (syncInFlightRef.current) {
        return syncInFlightRef.current;
      }

      if (!quiet) setRefreshing(true);
      const run = (async () => {
        try {
          let payload = null;
          try {
            payload = await fetchBootstrap(activePatientId);
          } catch (bootErr) {
            // Backward-compatible fallback if talking to an older backend without /api/bootstrap
            if (bootErr?.status !== 404) throw bootErr;
          }

          if (!userRef.current) return;

          if (payload) {
            if (Array.isArray(payload.profiles)) setProfiles(payload.profiles);
            if (payload.family_links) setFamilyLinks(payload.family_links);
            setMedical(normalizeMedical(payload.medical));
            setRequests(Array.isArray(payload.requests) ? payload.requests.map(normalizeRequest) : []);
            setAuthorisedPeople(Array.isArray(payload.authorised_people) ? payload.authorised_people : []);
            setCheckIns(Array.isArray(payload.check_ins) ? payload.check_ins : []);
            if (Array.isArray(payload.pharmacies) && payload.pharmacies.length > 0) {
              setPharmacies(payload.pharmacies);
            }
            setPharmacyOrders(Array.isArray(payload.pharmacy_orders) ? payload.pharmacy_orders : []);
            setMedications(Array.isArray(payload.medications) ? payload.medications : []);
            setMedicationLogs(Array.isArray(payload.medication_logs) ? payload.medication_logs : []);
            setAppointments(Array.isArray(payload.appointments) ? payload.appointments : []);
            setNotificationsByRole({
              older_adult: Array.isArray(payload.notifications_by_role?.older_adult)
                ? payload.notifications_by_role.older_adult
                : [],
              family: Array.isArray(payload.notifications_by_role?.family)
                ? payload.notifications_by_role.family
                : [],
              caregiver: Array.isArray(payload.notifications_by_role?.caregiver)
                ? payload.notifications_by_role.caregiver
                : [],
            });
          } else {
            const [
              profRes,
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
              famLinksRes,
            ] = await Promise.all([
              fetchProfiles().catch(() => []),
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
              fetchFamilyLinks().catch(() => null),
            ]);

            if (!userRef.current) return;
            if (Array.isArray(profRes)) setProfiles(profRes);
            if (famLinksRes) setFamilyLinks(famLinksRes);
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
          }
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
    },
    [activePatientId]
  );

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

    function runAutoAndSync() {
      // Load dashboard immediately without blocking on automation checks
      syncAll({ quiet: true });
      const now = Date.now();
      if (now - lastAutoCheckRef.current >= 30000) {
        lastAutoCheckRef.current = now;
        runAutomationChecks(activePatientId)
          .then((res) => {
            const changed =
              (res?.missed_medications_detected || 0) > 0 ||
              (res?.upcoming_appointments_detected || 0) > 0 ||
              (res?.auto_assigned_tasks?.length || 0) > 0 ||
              (res?.escalated_requests?.length || 0) > 0;
            if (changed && userRef.current) {
              syncAll({ quiet: true });
            }
          })
          .catch(() => {
            // Non-fatal
          });
      }
    }

    const initialTimer = setTimeout(runAutoAndSync, 0);
    const interval = setInterval(() => {
      if (!document.hidden && userRef.current) runAutoAndSync();
    }, 20000);

    function handleVisibilityChange() {
      if (!document.hidden && userRef.current) runAutoAndSync();
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [syncAll, user, activePatientId]);

  // Real-time Server-Sent Events (SSE) synchronization across Senior, Family & Caregiver phones
  useEffect(() => {
    if (!user || typeof EventSource === "undefined") return undefined;
    const streamUrl = getEventsStreamUrl();
    if (!streamUrl) return undefined;

    const es = new EventSource(streamUrl);
    es.addEventListener("care_sync", (ev) => {
      try {
        const data = JSON.parse(ev.data || "{}");
        if (data?.title || data?.message) {
          if (liveToastTimerRef.current) clearTimeout(liveToastTimerRef.current);
          setLiveToast(data);
          liveToastTimerRef.current = setTimeout(() => setLiveToast(null), 6500);
        }
      } catch {
        // Ignore malformed event payload
      }
      syncAll({ quiet: true });
    });

    es.onerror = () => {
      // Browser EventSource automatically reconnects; polling acts as backup
    };

    return () => {
      es.close();
      if (liveToastTimerRef.current) {
        clearTimeout(liveToastTimerRef.current);
        liveToastTimerRef.current = null;
      }
    };
  }, [user, syncAll]);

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
    setActiveTab("home");
    setSubView(null);
    syncAll({ quiet: true });
  }

  function handleLogout() {
    logoutUser().catch(() => {});
    setAuthToken(null);
    setUser(null);
    setSubView(null);
    try {
      sessionStorage.removeItem(SESSION_AUTH_KEY);
    } catch {
      // Ignore storage errors
    }
  }

  /* ---------- Backend Action Handlers ---------- */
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
    const scopedPayload = { ...payload, patient_id: activePatientId };
    const created = normalizeRequest(await createCareRequest(scopedPayload));
    setApiOnline(true);
    setRequests((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
    syncAll({ quiet: true });
    return created;
  }

  async function handleAssignCaregiver(requestId, personId) {
    const updated = normalizeRequest(await assignCaregiver(requestId, { person_id: personId }));
    setApiOnline(true);
    setRequests((prev) => prev.map((item) => (item.id === requestId ? updated : item)));
    syncAll({ quiet: true });
  }

  async function handleCaregiverAction(requestId, payload) {
    const updated = normalizeRequest(await updateCareRequestStatus(requestId, payload));
    setApiOnline(true);
    setRequests((prev) => prev.map((item) => (item.id === requestId ? updated : item)));
    syncAll({ quiet: true });
  }

  async function handleEscalateRequest(requestId, reason) {
    const updated = normalizeRequest(await escalateCareRequest(requestId, { reason }));
    setApiOnline(true);
    setRequests((prev) => prev.map((item) => (item.id === requestId ? updated : item)));
    syncAll({ quiet: true });
  }

  async function handleRunEscalationCheck(timeoutMinutes = 2) {
    const escalated = await runEscalationCheck(timeoutMinutes);
    setApiOnline(true);
    await syncAll({ quiet: true });
    return escalated;
  }

  async function handleCreateCheckIn(payload) {
    const scopedPayload = { ...payload, patient_id: activePatientId };
    const created = await createCheckIn(scopedPayload);
    setApiOnline(true);
    setCheckIns((prev) => [created, ...prev.filter((item) => item.id !== created.id)]);
    syncAll({ quiet: true });
  }

  async function handleMarkNotificationRead(notificationId) {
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
    syncAll({ quiet: true });
  }

  async function handleMarkAllNotificationsRead(role) {
    const unread = (notificationsByRole[role] || []).filter((n) => !n.read);
    if (unread.length === 0) return;
    await markAllNotificationsRead(role);
    setApiOnline(true);
    setNotificationsByRole((prev) => ({
      ...prev,
      [role]: (prev[role] || []).map((item) => ({ ...item, read: true })),
    }));
    syncAll({ quiet: true });
  }

  async function handleAddAuthorisedPerson(payload) {
    const created = await addAuthorisedPerson(payload);
    setApiOnline(true);
    setAuthorisedPeople((prev) => [...prev, created]);
    syncAll({ quiet: true });
  }

  async function handleDeleteAuthorisedPerson(personId) {
    await deleteAuthorisedPerson(personId);
    setApiOnline(true);
    setAuthorisedPeople((prev) => prev.filter((item) => item.id !== personId));
    syncAll({ quiet: true });
  }

  async function handlePlacePharmacyOrder(payload) {
    const created = await createPharmacyOrder(payload);
    setPharmacyOrders((prev) => [created, ...prev]);
    setApiOnline(true);
    syncAll({ quiet: true });
    return { order: created, offlineFallback: false };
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
    try {
      const updated = await updatePharmacyOrderStatus(order.id, { status: nextStatus, note });
      setPharmacyOrders((prev) => prev.map((item) => (item.id === order.id ? updated : item)));
      setApiOnline(true);
      syncAll({ quiet: true });
    } catch (error) {
      setPharmacyOrderErrors((prev) => ({
        ...prev,
        [order.id]: error?.message || "Could not update order status.",
      }));
    } finally {
      setUpdatingOrderId(null);
    }
  }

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
    if (result?.escalated || (Array.isArray(result?.actions_taken) && result.actions_taken.length > 0)) {
      await syncAll({ quiet: true });
    }
    return result;
  }

  async function handleSendAssistantVoice(payload) {
    const result = await sendAssistantVoice({ ...payload, patient_id: activePatientId });
    setApiOnline(true);
    if (result?.escalated || (Array.isArray(result?.actions_taken) && result.actions_taken.length > 0)) {
      await syncAll({ quiet: true });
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

  async function handleRegenerateFamilyCode() {
    const res = await regenerateFamilyCode();
    setFamilyLinks((prev) => ({ ...(prev || {}), my_code: res.code }));
    await syncAll({ quiet: true });
    return res;
  }

  async function handleConnectFamilyCode(code) {
    const link = await connectWithFamilyCode(code);
    if (link?.patient_id) {
      setSelectedPatientId(link.patient_id);
    }
    await syncAll({ quiet: true });
    return link;
  }

  async function handleTriggerSos(reasonText) {
    setSosBusy(true);
    setSosError("");
    setSosResult(null);
    try {
      const req = await triggerEmergencySos(
        activePatientId,
        reasonText || `1-Tap Emergency SOS triggered by ${user?.name || "Senior Citizen"}.`
      );
      setSosResult(req);
      await syncAll({ quiet: true });
    } catch (err) {
      setSosError(err?.message || "Could not send SOS alert. Please call 112 or 108 directly.");
    } finally {
      setSosBusy(false);
    }
  }

  if (!user) {
    return <LoginPage onLogin={handleLogin} />;
  }

  const roleKey =
    user.role === "family" ? "family" : user.role === "caregiver" ? "caregiver" : "older_adult";
  const roleNotifications = notificationsByRole[roleKey] || [];
  const pendingMedCount = medications.filter((m) => m.today_status !== "taken").length;

  // EXACT 5-tab mobile bottom nav bar with BIG raised center Voice / Mic button:
  // Home  |  Health  |  (BIG) Voice  |  Search  |  Profile
  const navItems = [
    { id: "home", label: "Home", shortLabel: "Home", icon: IconHome },
    {
      id: "health",
      label: "Health",
      shortLabel: "Health",
      icon: IconHeart,
      badge: pendingMedCount,
    },
    {
      id: "voice",
      label: "Voice Assistant",
      shortLabel: "Voice",
      icon: IconMic,
      center: true,
    },
    { id: "search", label: "Search", shortLabel: "Search", icon: IconSearch },
    { id: "profile", label: "Profile", shortLabel: "Profile", icon: IconUser },
  ];

  function handleTabChange(nextTab) {
    if (nextTab === "voice") {
      setVoiceSheetOpen(true);
      return;
    }
    setSubView(null);
    setActiveTab(nextTab);
  }

  function handleNavigateView(target) {
    if (target === "voice") {
      setVoiceSheetOpen(true);
      return;
    }
    if (["home", "health", "search", "profile"].includes(target)) {
      setSubView(null);
      setActiveTab(target);
      return;
    }
    if (target === "medications") {
      setSubView(null);
      setActiveTab("health");
      return;
    }
    if (["appointments", "emergency", "family", "services"].includes(target)) {
      setSubView(target);
      return;
    }
    setSubView(null);
    setActiveTab("home");
  }

  const titleOverride =
    subView === "emergency"
      ? "Emergency Assistance"
      : subView === "appointments"
        ? "Appointments"
        : subView === "family"
          ? "Family & Care Team"
          : subView === "services"
            ? user.role === "older_adult"
              ? "Care Requests"
              : "Caregiver Board"
            : activeTab === "health"
              ? "Health"
              : activeTab === "voice"
                ? "Voice Assistant"
                : activeTab === "search"
                  ? "Search"
                  : activeTab === "profile"
                    ? "Profile"
                    : "";

  return (
    <AppShell
      user={user}
      navItems={navItems}
      activeTab={activeTab}
      titleOverride={titleOverride}
      onTabChange={handleTabChange}
      onNavigateView={handleNavigateView}
      onLogout={handleLogout}
      onOpenEmergency={() => setSubView("emergency")}
      notifications={roleNotifications}
      onMarkNotificationRead={handleMarkNotificationRead}
      onMarkAllNotificationsRead={() => handleMarkAllNotificationsRead(roleKey)}
      apiOnline={apiOnline}
      refreshing={refreshing}
      lastSyncedAt={lastSyncedAt}
      onRefresh={() => syncAll({ quiet: false })}
    >
      {/* SECONDARY VIEWS (from Quick Actions / Menu Drawer / Search) */}
      {subView === "emergency" && (
        <EmergencyView
          user={user}
          medical={medical}
          authorisedPeople={authorisedPeople}
          sosBusy={sosBusy}
          sosResult={sosResult}
          sosError={sosError}
          onTriggerSos={handleTriggerSos}
          onBack={() => setSubView(null)}
        />
      )}

      {subView === "appointments" && (
        <AppointmentsView
          appointments={appointments}
          onCreateAppointment={handleCreateAppointment}
          onUpdateAppointment={handleUpdateAppointment}
          onDeleteAppointment={handleDeleteAppointment}
          onCheckAppointmentReminders={handleCheckAppointmentReminders}
        />
      )}

      {subView === "family" && (
        <OlderAdultView
          user={user}
          section="family"
          medications={medications}
          appointments={appointments}
          requests={requests}
          authorisedPeople={authorisedPeople}
          checkIns={checkIns}
          notifications={roleNotifications}
          familyLinks={familyLinks}
          activePatientId={activePatientId}
          onRegenerateFamilyCode={handleRegenerateFamilyCode}
          onConnectFamilyCode={handleConnectFamilyCode}
          onSelectSenior={(pid) => setSelectedPatientId(pid)}
          onTabChange={handleTabChange}
          onOpenAppointments={() => setSubView("appointments")}
          onOpenFamily={() => setSubView("family")}
          onOpenEmergency={() => setSubView("emergency")}
          onOpenCaregiverDashboard={() => setSubView("services")}
          onLogMedication={handleLogMedication}
          onAnalyzeRequest={handleAnalyzeRequest}
          onCreateRequest={handleCreateRequest}
          onCreateCheckIn={handleCreateCheckIn}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllNotificationsRead={() => handleMarkAllNotificationsRead(roleKey)}
        />
      )}

      {subView === "services" && (
        <CaregiverDashboardView
          user={user}
          section="activities"
          medical={medical}
          profiles={profiles}
          medications={medications}
          appointments={appointments}
          requests={requests}
          authorisedPeople={authorisedPeople}
          checkIns={checkIns}
          notifications={roleNotifications}
          pharmacies={pharmacies}
          pharmacyOrders={pharmacyOrders}
          updatingOrderId={updatingOrderId}
          pharmacyOrderErrors={pharmacyOrderErrors}
          onTabChange={handleNavigateView}
          onOpenMedications={() => handleNavigateView("health")}
          onOpenAppointments={() => setSubView("appointments")}
          onAssignCaregiver={handleAssignCaregiver}
          onCaregiverAction={handleCaregiverAction}
          onEscalateRequest={handleEscalateRequest}
          onRunEscalationCheck={handleRunEscalationCheck}
          onCheckMissedMedications={handleCheckMissedMedications}
          onCheckAppointmentReminders={handleCheckAppointmentReminders}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllNotificationsRead={() => handleMarkAllNotificationsRead(roleKey)}
          onAddAuthorisedPerson={handleAddAuthorisedPerson}
          onDeleteAuthorisedPerson={handleDeleteAuthorisedPerson}
          onAdvancePharmacyOrder={handleAdvancePharmacyOrder}
        />
      )}

      {/* PRIMARY 5 TABS: Home | Health | (BIG) Voice | Search | Profile */}
      {!subView && activeTab === "home" && (
        <OlderAdultView
          user={user}
          section="home"
          medications={medications}
          appointments={appointments}
          requests={requests}
          authorisedPeople={authorisedPeople}
          checkIns={checkIns}
          notifications={roleNotifications}
          familyLinks={familyLinks}
          activePatientId={activePatientId}
          onRegenerateFamilyCode={handleRegenerateFamilyCode}
          onConnectFamilyCode={handleConnectFamilyCode}
          onSelectSenior={(pid) => setSelectedPatientId(pid)}
          onTabChange={handleTabChange}
          onOpenAppointments={() => setSubView("appointments")}
          onOpenFamily={() => setSubView("family")}
          onOpenEmergency={() => setSubView("emergency")}
          onOpenCaregiverDashboard={() => setSubView("services")}
          onLogMedication={handleLogMedication}
          onAnalyzeRequest={handleAnalyzeRequest}
          onCreateRequest={handleCreateRequest}
          onCreateCheckIn={handleCreateCheckIn}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllNotificationsRead={() => handleMarkAllNotificationsRead(roleKey)}
        />
      )}

      {!subView && activeTab === "health" && (
        <CareMedicationView
          user={user}
          medical={medical}
          medications={medications}
          medicationLogs={medicationLogs}
          pharmacies={pharmacies}
          pharmacyOrders={pharmacyOrders}
          pharmacyOffline={!apiOnline}
          updatingOrderId={updatingOrderId}
          pharmacyOrderErrors={pharmacyOrderErrors}
          onLogMedication={handleLogMedication}
          onCreateMedication={handleCreateMedication}
          onDeleteMedication={handleDeleteMedication}
          onCheckMissedMedications={handleCheckMissedMedications}
          onPlacePharmacyOrder={handlePlacePharmacyOrder}
          onAdvancePharmacyOrder={handleAdvancePharmacyOrder}
        />
      )}

      {!subView && activeTab === "voice" && (
        <TalkToCareCircleView
          onSendAssistantChat={handleSendAssistantChat}
          onNavigate={handleNavigateView}
          onOpenEmergency={() => setSubView("emergency")}
        />
      )}

      {!subView && activeTab === "search" && (
        <SearchView
          user={user}
          medical={medical}
          medications={medications}
          appointments={appointments}
          requests={requests}
          authorisedPeople={authorisedPeople}
          onNavigate={handleNavigateView}
        />
      )}

      {!subView && activeTab === "profile" && (
        <ProfileView
          user={user}
          medical={medical}
          familyLinks={familyLinks}
          activePatientId={activePatientId}
          onRegenerateFamilyCode={handleRegenerateFamilyCode}
          onConnectFamilyCode={handleConnectFamilyCode}
          onSelectSenior={(pid) => setSelectedPatientId(pid)}
          browserNotifPerm={browserNotifPerm}
          onEnableBrowserNotifications={handleEnableBrowserNotifications}
          onOpenEmergency={() => setSubView("emergency")}
          onOpenAppointments={() => setSubView("appointments")}
          onLogout={handleLogout}
        />
      )}

      {/* Google-Voice-Style Floating Instant-Listen Sheet */}
      <VoiceAssistantSheet
        open={voiceSheetOpen}
        onClose={() => setVoiceSheetOpen(false)}
        onSendAssistantChat={handleSendAssistantChat}
        onSendAssistantVoice={handleSendAssistantVoice}
        onNavigate={handleNavigateView}
        onOpenEmergency={() => setSubView("emergency")}
      />

      {/* Real-Time Cross-Device Sync Toast */}
      {liveToast && (
        <div
          className={`cc-sync-toast ${liveToast.severity === "urgent" ? "urgent" : liveToast.severity === "warning" ? "warning" : ""}`}
          role="status"
          aria-live="polite"
        >
          <div style={{ minWidth: 0, flex: 1 }}>
            <p style={{ margin: 0, fontSize: "0.72rem", fontWeight: 700, opacity: 0.85, textTransform: "uppercase", letterSpacing: "0.06em" }}>
              Live Sync · {liveToast.title || "Update"}
            </p>
            {liveToast.message && (
              <p style={{ margin: "3px 0 0", fontSize: "0.9rem", lineHeight: 1.35 }}>
                {liveToast.message}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => setLiveToast(null)}
            aria-label="Dismiss notification"
            style={{
              border: "none",
              background: "rgba(255,255,255,0.16)",
              color: "#ffffff",
              borderRadius: "50%",
              width: 28,
              height: 28,
              fontWeight: 700,
              flexShrink: 0,
            }}
          >
            ×
          </button>
        </div>
      )}
    </AppShell>
  );
}
