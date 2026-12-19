import { useEffect, useState } from "react";
import Navbar from "./components/Navbar";
import LoginPage from "./pages/LoginPage";
import OlderAdultDashboard from "./pages/OlderAdultDashboard";
import {
  createPharmacyOrder,
  fetchPharmacies,
  fetchPharmacyOrders,
  updatePharmacyOrderStatus,
} from "./api";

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
import {
  INITIAL_AUTHORISED_PEOPLE,
  INITIAL_REQUESTS,
  MOCK_PHARMACIES,
} from "./data/mockData";

export default function App() {
  const [user, setUser] = useState(null);
  const [requests, setRequests] = useState(INITIAL_REQUESTS);
  const [authorisedPeople, setAuthorisedPeople] = useState(INITIAL_AUTHORISED_PEOPLE);
  const [pharmacies, setPharmacies] = useState(MOCK_PHARMACIES);
  const [pharmacyOrders, setPharmacyOrders] = useState([]);
  const [pharmacyOffline, setPharmacyOffline] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState(null);
  const [pharmacyOrderErrors, setPharmacyOrderErrors] = useState({});

  useEffect(() => {
    let active = true;

    async function loadPharmacyData() {
      try {
        const [remotePharmacies, remoteOrders] = await Promise.all([
          fetchPharmacies(),
          fetchPharmacyOrders(),
        ]);
        if (!active) return;
        if (Array.isArray(remotePharmacies) && remotePharmacies.length > 0) {
          setPharmacies(remotePharmacies);
        }
        if (Array.isArray(remoteOrders)) {
          setPharmacyOrders(remoteOrders);
        }
        setPharmacyOffline(false);
      } catch {
        if (!active) return;
        setPharmacies(MOCK_PHARMACIES);
        setPharmacyOffline(true);
      }
    }

    loadPharmacyData();
    return () => {
      active = false;
    };
  }, []);

  function handleCreateRequest(newTask) {
    setRequests((prev) => [newTask, ...prev]);
  }

  function handleAddAuthorisedPerson(person) {
    setAuthorisedPeople((prev) => [...prev, person]);
  }

  async function handlePlacePharmacyOrder(payload) {
    try {
      const created = await createPharmacyOrder(payload);
      setPharmacyOrders((prev) => [created, ...prev]);
      setPharmacyOffline(false);
      return { order: created, offlineFallback: false };
    } catch (error) {
      // Only fall back to local demo state when the backend is unreachable.
      if (error?.status) {
        throw error;
      }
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
      setPharmacyOffline(true);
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

    const applyLocalSimulation = () => {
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
      // Orders created purely offline do not exist on the backend.
      if (typeof order.id === "string" && order.id.startsWith("demo-order-")) {
        applyLocalSimulation();
        return;
      }

      const updated = await updatePharmacyOrderStatus(order.id, {
        status: nextStatus,
        note,
      });
      setPharmacyOrders((prev) =>
        prev.map((item) => (item.id === order.id ? updated : item))
      );
      setPharmacyOffline(false);
    } catch (error) {
      // Preserve HTTP 4xx/5xx validation errors without corrupting state.
      if (error?.status) {
        setPharmacyOrderErrors((prev) => ({
          ...prev,
          [order.id]: error.message || "Could not update order status.",
        }));
        return;
      }
      // Fall back cleanly only when backend is unreachable.
      applyLocalSimulation();
      setPharmacyOffline(true);
    } finally {
      setUpdatingOrderId(null);
    }
  }

  if (!user) {
    return (
      <div className="app-shell">
        <LoginPage onLogin={setUser} />
      </div>
    );
  }

  return (
    <div className="app-shell">
      <Navbar user={user} onLogout={() => setUser(null)} />

      {user.id === "older_adult" ? (
        <OlderAdultDashboard
          user={user}
          requests={requests}
          authorisedPeople={authorisedPeople}
          pharmacies={pharmacies}
          pharmacyOrders={pharmacyOrders}
          pharmacyOffline={pharmacyOffline}
          updatingOrderId={updatingOrderId}
          pharmacyOrderErrors={pharmacyOrderErrors}
          onCreateRequest={handleCreateRequest}
          onAddAuthorisedPerson={handleAddAuthorisedPerson}
          onPlacePharmacyOrder={handlePlacePharmacyOrder}
          onAdvancePharmacyOrder={handleAdvancePharmacyOrder}
        />
      ) : (
        <main className="page-content view-enter">
          <section className="panel">
            <span className="badge badge-blue">{user.roleLabel}</span>
            <h1 className="page-heading" style={{ marginTop: 10 }}>
              {user.name}
            </h1>
            <p className="page-lead" style={{ marginBottom: 18 }}>
              {requests.length} care request{requests.length !== 1 ? "s" : ""} currently tracked.
              The full Family Member and Caregiver screens are next once you approve the Older Adult layout.
            </p>
            <button type="button" className="btn btn-secondary" onClick={() => setUser(null)}>
              Back to Profile Selection
            </button>
          </section>
        </main>
      )}
    </div>
  );
}
