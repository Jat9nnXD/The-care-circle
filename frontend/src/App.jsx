import { useState } from "react";
import Navbar from "./components/Navbar";
import LoginPage from "./pages/LoginPage";
import OlderAdultDashboard from "./pages/OlderAdultDashboard";
import { INITIAL_AUTHORISED_PEOPLE, INITIAL_REQUESTS } from "./data/mockData";

export default function App() {
  const [user, setUser] = useState(null);
  const [requests, setRequests] = useState(INITIAL_REQUESTS);
  const [authorisedPeople, setAuthorisedPeople] = useState(INITIAL_AUTHORISED_PEOPLE);

  function handleCreateRequest(newTask) {
    setRequests((prev) => [newTask, ...prev]);
  }

  function handleAddAuthorisedPerson(person) {
    setAuthorisedPeople((prev) => [...prev, person]);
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
          onCreateRequest={handleCreateRequest}
          onAddAuthorisedPerson={handleAddAuthorisedPerson}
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
