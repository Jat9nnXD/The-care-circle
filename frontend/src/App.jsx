import { useCallback, useEffect, useState } from "react";
import AppShell from "./components/AppShell";
import LoginPage from "./pages/LoginPage";
import OlderAdultView from "./components/OlderAdultView";
import FamilyView from "./components/FamilyView";
import CaregiverView from "./components/CaregiverView";
import {
  IconBell,
  IconClipboard,
  IconHelp,
  IconHome,
  IconMedical,
  IconPeople,
  IconStore,
} from "./components/Icons";
import {
  addAuthorisedPerson,
  analyzeCareRequest,
  assignCaregiver,
  createCareRequest,
  createCheckIn,
  createPharmacyOrder,
  deleteAuthorisedPerson,
  escalateCareRequest,
  fetchAuthorisedPeople,
  fetchCheckIns,
  fetchMedicalHistory,
  fetchNotifications,
  fetchPharmacies,
  fetchPharmacyOrders,
  fetchRequests,
  markNotificationRead,
  runEscalationCheck,
  updateCareRequestStatus,
  updatePharmacyOrderStatus,
} from "./api";
import {
  INITIAL_AUTHORISED_PEOPLE,
  INITIAL_REQUESTS,
  MEDICAL_PROFILE,
  MOCK_PHARMACIES,
} from "./data/mockData";

const NEXT_ORDER_STATUS = {
  sent: "confirmed",
  confirmed: "preparing",
  preparing: "ready",
  ready: "delivered",
};

const DEFAULT_TAB = {
  older_adult: "home",
  family: "overview",
  caregiver: "tasks",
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

export default function App() {
  const [user, setUser] = useState(null);
  const [activeTab, setActiveTab] = useState("home");

  const [apiOnline, setApiOnline] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [medical, setMedical] = useState(MEDICAL_PROFILE);
  const [requests, setRequests] = useState(INITIAL_REQUESTS);
  const [authorisedPeople, setAuthorisedPeople] = useState(INITIAL_AUTHORISED_PEOPLE);
  const [checkIns, setCheckIns] = useState([]);
  const [notificationsByRole, setNotificationsByRole] = useState({
    older_adult: [],
    family: [],
    caregiver: [],
  });
  const [pharmacies, setPharmacies] = useState(MOCK_PHARMACIES);
  const [pharmacyOrders, setPharmacyOrders] = useState([]);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [pharmacyOrderErrors, setPharmacyOrderErrors] = useState({});

  const syncAll = useCallback(async ({ quiet = false } = {}) => {
    if (!quiet) setRefreshing(true);
    try {
      const [
        medRes,
        reqRes,
        peopleRes,
        checkRes,
        pharmRes,
        orderRes,
        nOld,
        nFam,
        nCare,
      ] = await Promise.all([
        fetchMedicalHistory("older_adult"),
        fetchRequests(),
        fetchAuthorisedPeople(),
        fetchCheckIns(),
        fetchPharmacies(),
        fetchPharmacyOrders(),
        fetchNotifications("older_adult"),
        fetchNotifications("family"),
        fetchNotifications("caregiver"),
      ]);

      setMedical(medRes);
      setRequests(reqRes);
      setAuthorisedPeople(peopleRes);
      setCheckIns(checkRes);
      if (Array.isArray(pharmRes) && pharmRes.length > 0) setPharmacies(pharmRes);
      setPharmacyOrders(orderRes);
      setNotificationsByRole({
        older_adult: nOld,
        family: nFam,
        caregiver: nCare,
      });
      setApiOnline(true);
    } catch {
      setApiOnline(false);
    } finally {
      if (!quiet) setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      syncAll({ quiet: true });
    }, 0);
    const interval = setInterval(() => {
      syncAll({ quiet: true });
    }, 8000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [syncAll]);

  function handleLogin(profile) {
    setUser(profile);
    setActiveTab(DEFAULT_TAB[profile.id] || "home");
    syncAll({ quiet: true });
  }

  function handleSwitchUser(profile) {
    setUser(profile);
    setActiveTab(DEFAULT_TAB[profile.id] || "home");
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
    try {
      const created = await createCareRequest(payload);
      setApiOnline(true);
      await syncAll({ quiet: true });
      return created;
    } catch (error) {
      if (error?.status) throw error;
      setApiOnline(false);
      const localReq = {
        id: `demo-req-${Date.now()}`,
        ...payload,
        status: "pending",
        assigned_to: "Not assigned yet",
        created_at: new Date().toISOString(),
        status_note: "Saved locally (backend offline).",
      };
      setRequests((prev) => [localReq, ...prev]);
      return localReq;
    }
  }

  async function handleAssignCaregiver(requestId, personId) {
    await assignCaregiver(requestId, { person_id: personId });
    await syncAll({ quiet: true });
  }

  async function handleCaregiverAction(requestId, payload) {
    await updateCareRequestStatus(requestId, payload);
    await syncAll({ quiet: true });
  }

  async function handleEscalateRequest(requestId, reason) {
    await escalateCareRequest(requestId, { reason });
    await syncAll({ quiet: true });
  }

  async function handleRunEscalationCheck(timeoutMinutes = 0) {
    const escalated = await runEscalationCheck(timeoutMinutes);
    await syncAll({ quiet: true });
    return escalated;
  }

  async function handleCreateCheckIn(payload) {
    try {
      await createCheckIn(payload);
      setApiOnline(true);
      await syncAll({ quiet: true });
    } catch (error) {
      if (error?.status) throw error;
      setApiOnline(false);
      setCheckIns((prev) => [
        {
          id: `demo-chk-${Date.now()}`,
          patient_id: "older_adult",
          patient_name: "Asha Mehta",
          state: payload.state,
          note: payload.state === "fine" ? "I am feeling fine today." : "I would like someone to check on me.",
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
    }
  }

  async function handleMarkNotificationRead(notificationId) {
    try {
      await markNotificationRead(notificationId);
      await syncAll({ quiet: true });
    } catch {
      setNotificationsByRole((prev) => {
        const next = { ...prev };
        for (const roleKey of Object.keys(next)) {
          next[roleKey] = next[roleKey].map((n) =>
            n.id === notificationId ? { ...n, read: true } : n
          );
        }
        return next;
      });
    }
  }

  async function handleAddAuthorisedPerson(payload) {
    const created = await addAuthorisedPerson(payload);
    setAuthorisedPeople((prev) => [...prev, created]);
    await syncAll({ quiet: true });
  }

  async function handleDeleteAuthorisedPerson(personId) {
    await deleteAuthorisedPerson(personId);
    await syncAll({ quiet: true });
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

  if (!user) {
    return <LoginPage onLogin={handleLogin} />;
  }

  const pendingReqCount = requests.filter((r) => r.status === "pending").length;
  const escalatedCount = requests.filter((r) => r.status === "escalated").length;
  const activeCaregiverCount = requests.filter((r) => r.status === "assigned" || r.status === "pending" || r.status === "escalated").length;
  const activeOrderCount = pharmacyOrders.filter((o) => o.status !== "delivered" && o.status !== "cancelled").length;

  const famUnread = notificationsByRole.family.filter((n) => !n.read).length;
  const careUnread = notificationsByRole.caregiver.filter((n) => !n.read).length;

  const navItemsByRole = {
    older_adult: [
      { id: "home", label: "Home", title: "Older Adult Home", icon: IconHome },
      {
        id: "help",
        label: "Get Help",
        shortLabel: "Help",
        title: "Ask for Help",
        icon: IconHelp,
        badge: requests.filter((r) => r.status !== "completed").length,
      },
      {
        id: "medical",
        label: "Medical & Pharmacy",
        shortLabel: "Medical",
        title: "Medical History & Pharmacy",
        icon: IconMedical,
        badge: activeOrderCount,
      },
      {
        id: "people",
        label: "Authorised People",
        shortLabel: "People",
        title: "Authorised People",
        icon: IconPeople,
      },
    ],
    family: [
      {
        id: "overview",
        label: "Overview",
        title: "Family Overview",
        icon: IconHome,
        badge: escalatedCount,
        badgeAlert: true,
      },
      {
        id: "requests",
        label: "Care Requests",
        shortLabel: "Requests",
        title: "Care Requests",
        icon: IconClipboard,
        badge: pendingReqCount + escalatedCount,
      },
      {
        id: "alerts",
        label: "Alerts & Check-Ins",
        shortLabel: "Alerts",
        title: "Alerts & Check-Ins",
        icon: IconBell,
        badge: famUnread,
      },
      {
        id: "medical",
        label: "Medical & Pharmacy",
        shortLabel: "Medical",
        title: "Medical Summary & Pharmacy",
        icon: IconMedical,
      },
      {
        id: "people",
        label: "Authorised People",
        shortLabel: "People",
        title: "Authorised People",
        icon: IconPeople,
      },
    ],
    caregiver: [
      {
        id: "tasks",
        label: "Task Board",
        shortLabel: "Tasks",
        title: "Caregiver Task Board",
        icon: IconClipboard,
        badge: activeCaregiverCount,
      },
      {
        id: "pharmacy",
        label: "Pharmacy Pickups",
        shortLabel: "Pharmacy",
        title: "Pharmacy Pickups",
        icon: IconStore,
        badge: activeOrderCount,
      },
      {
        id: "alerts",
        label: "Alerts",
        title: "Caregiver Alerts",
        icon: IconBell,
        badge: careUnread,
      },
    ],
  };

  return (
    <AppShell
      user={user}
      navItems={navItemsByRole[user.id] || navItemsByRole.older_adult}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onSwitchUser={handleSwitchUser}
      onLogout={() => setUser(null)}
      apiOnline={apiOnline}
      refreshing={refreshing}
      onRefresh={() => syncAll({ quiet: false })}
    >
      {user.id === "older_adult" && (
        <OlderAdultView
          user={user}
          activeTab={activeTab}
          onTabChange={setActiveTab}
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
          onAddAuthorisedPerson={handleAddAuthorisedPerson}
          onDeleteAuthorisedPerson={handleDeleteAuthorisedPerson}
          onPlacePharmacyOrder={handlePlacePharmacyOrder}
          onAdvancePharmacyOrder={handleAdvancePharmacyOrder}
        />
      )}

      {user.id === "family" && (
        <FamilyView
          user={user}
          activeTab={activeTab}
          onTabChange={setActiveTab}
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
          onAddAuthorisedPerson={handleAddAuthorisedPerson}
          onDeleteAuthorisedPerson={handleDeleteAuthorisedPerson}
          onAdvancePharmacyOrder={handleAdvancePharmacyOrder}
        />
      )}

      {user.id === "caregiver" && (
        <CaregiverView
          user={user}
          activeTab={activeTab}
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
          onAdvancePharmacyOrder={handleAdvancePharmacyOrder}
        />
      )}
    </AppShell>
  );
}
