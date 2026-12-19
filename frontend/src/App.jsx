import { useEffect, useState } from "react";
import Navbar from "./components/Navbar";
import LoginPage from "./pages/LoginPage";
import OlderAdultDashboard from "./pages/OlderAdultDashboard";
import {
  createPharmacyOrder,
  fetchPharmacies,
  fetchPharmacyOrders,
} from "./api";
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
          onCreateRequest={handleCreateRequest}
          onAddAuthorisedPerson={handleAddAuthorisedPerson}
          onPlacePharmacyOrder={handlePlacePharmacyOrder}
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
