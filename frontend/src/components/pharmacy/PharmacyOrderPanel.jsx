import { useState } from "react";
import {
  IconArrowLeft,
  IconCheck,
  IconClock,
  IconPeople,
  IconPhone,
  IconShield,
  IconStore,
  IconTruck,
} from "../ui/Icons";
import { MEDICAL_PROFILE } from "../../data/mockData";

export default function PharmacyOrderPanel({
  pharmacies,
  isOffline,
  onPlaceOrder,
  onClose,
}) {
  const defaultMedicines = MEDICAL_PROFILE.medicines.map((m) => m.name);
  const [selectedPharmacyId, setSelectedPharmacyId] = useState(pharmacies[0]?.id || "");
  const [selectedMedicines, setSelectedMedicines] = useState(defaultMedicines);
  const [fulfillment, setFulfillment] = useState("delivery");
  const [notes, setNotes] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [placedOrder, setPlacedOrder] = useState(null);
  const [usedOfflineFallback, setUsedOfflineFallback] = useState(false);

  const selectedPharmacy =
    pharmacies.find((p) => p.id === selectedPharmacyId) || pharmacies[0] || null;

  function toggleMedicine(name) {
    setSelectedMedicines((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
    setError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!selectedPharmacy) {
      setError("Please select a test pharmacy first.");
      return;
    }
    if (selectedMedicines.length === 0) {
      setError("Please select at least one medicine.");
      return;
    }
    if (!confirmed) {
      setError("Please tick the confirmation box before sending this test order.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const result = await onPlaceOrder({
        patient_id: "older_adult",
        pharmacy_id: selectedPharmacy.id,
        medicines: selectedMedicines,
        fulfillment,
        notes: notes.trim(),
        confirmed_by_user: true,
      });

      setPlacedOrder(result.order);
      setUsedOfflineFallback(result.offlineFallback);
    } catch (err) {
      setError(err?.message || "Could not send test pharmacy order. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleResetForNewOrder() {
    setPlacedOrder(null);
    setUsedOfflineFallback(false);
    setConfirmed(false);
    setNotes("");
    setError("");
  }

  return (
    <section
      className="panel notice-enter pharmacy-panel"
      aria-label="Test Pharmacy Order"
    >
      {/* Header row with Back / Close */}
      <div className="pharmacy-header">
        <button
          type="button"
          className="btn-outline-sm"
          onClick={onClose}
        >
          <IconArrowLeft size={16} />
          Close
        </button>
        <span className="badge badge-warn">
          <IconShield size={14} />
          Test Pharmacy
        </span>
      </div>

      <div style={{ marginTop: 12, marginBottom: 14 }}>
        <h3 className="card-title">Order from Test Pharmacy</h3>
        <p className="card-text">
          Choose a test partner pharmacy, review your daily medicines, and choose delivery or caregiver pickup.
        </p>
      </div>

      {/* Always-visible honest demo badge/notice */}
      <div className="demo-notice" role="note">
        <IconShield size={17} />
        <span>
          <strong>Test Pharmacy (Demo — no real medicines ordered)</strong>
        </span>
      </div>

      {(isOffline || usedOfflineFallback) && (
        <div className="panel-warn notice-enter" style={{ marginTop: 10, padding: "11px 14px" }} role="status">
          <p className="alert-body" style={{ fontSize: "0.9rem" }}>
            Backend offline — showing local test pharmacy demo
          </p>
        </div>
      )}

      {placedOrder ? (
        <div className="notice-enter" style={{ marginTop: 16 }}>
          <div className="panel-ok" role="status">
            <div className="alert-title-row">
              <IconCheck size={19} />
              <span>Test Order Sent</span>
            </div>
            <p className="alert-body">
              Sent to <strong>{placedOrder.pharmacy_name}</strong> for{" "}
              <strong>
                {placedOrder.fulfillment === "pickup" ? "Caregiver Pickup" : "Home Delivery"}
              </strong>
              .
            </p>
            <p className="alert-body" style={{ marginTop: 8, fontSize: "0.9rem" }}>
              Medicines: {placedOrder.medicines.join(", ")}
            </p>
            {placedOrder.notes && (
              <p className="alert-body" style={{ marginTop: 4, fontSize: "0.9rem" }}>
                Note: {placedOrder.notes}
              </p>
            )}
            <p className="alert-body" style={{ marginTop: 10, fontSize: "0.86rem", fontWeight: 600 }}>
              Test Pharmacy (Demo — no real medicines ordered)
            </p>
          </div>

          <div className="btn-row" style={{ marginTop: 14 }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleResetForNewOrder}
            >
              Send Another
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onClose}
            >
              Done
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} style={{ marginTop: 18 }}>
          {/* Step 1: Pharmacy Picker */}
          <p className="section-label">1. Choose a Test Pharmacy</p>
          <div className="pharmacy-list">
            {pharmacies.map((pharmacy) => {
              const isSelected = pharmacy.id === selectedPharmacy?.id;
              return (
                <div
                  key={pharmacy.id}
                  className={`pharmacy-card ${isSelected ? "is-selected" : ""}`}
                >
                  <button
                    type="button"
                    className="pharmacy-select-area"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedPharmacyId(pharmacy.id);
                      if (!pharmacy.supports_delivery && fulfillment === "delivery") {
                        setFulfillment("pickup");
                      }
                      setError("");
                    }}
                  >
                    <div className="pharmacy-card-top">
                      <div className="pharmacy-icon">
                        <IconStore size={19} />
                      </div>
                      <div className="pharmacy-info">
                        <p className="pharmacy-name">{pharmacy.name}</p>
                        <p className="pharmacy-meta">
                          {pharmacy.area} · <span className="tabular">{pharmacy.distance_label}</span>
                        </p>
                      </div>
                      <span className="radio-ring" aria-hidden="true">
                        {isSelected && <span className="radio-dot" />}
                      </span>
                    </div>

                    <div className="pharmacy-details">
                      <span className="pharmacy-chip">
                        <IconClock size={14} />
                        {pharmacy.hours_label}
                      </span>
                      <span className="pharmacy-chip">
                        <IconTruck size={14} />
                        {pharmacy.supports_delivery ? "Delivery available" : "Pickup only"}
                      </span>
                    </div>
                  </button>

                  <div className="pharmacy-card-actions">
                    <span className="pharmacy-phone tabular">{pharmacy.phone}</span>
                    <a
                      href={`tel:${pharmacy.phone.replace(/\s+/g, "")}`}
                      className="btn btn-secondary btn-compact"
                    >
                      <IconPhone size={15} />
                      Call
                    </a>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Step 2: Select Medicines */}
          <div style={{ marginTop: 20 }}>
            <p className="section-label">2. Select Medicines</p>
            <div className="med-check-list">
              {MEDICAL_PROFILE.medicines.map((med) => {
                const checked = selectedMedicines.includes(med.name);
                return (
                  <label
                    key={med.name}
                    className={`med-check-row ${checked ? "is-checked" : ""}`}
                  >
                    <input
                      type="checkbox"
                      className="med-checkbox-native"
                      checked={checked}
                      onChange={() => toggleMedicine(med.name)}
                    />
                    <span className="med-checkbox-box" aria-hidden="true">
                      {checked && <IconCheck size={15} />}
                    </span>
                    <span className="med-check-body">
                      <span className="med-check-title">{med.name}</span>
                      <span className="med-check-sub">
                        {med.purpose} · {med.schedule}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Step 3: Delivery or Caregiver Pickup */}
          <div style={{ marginTop: 20 }}>
            <p className="section-label">3. Delivery or Caregiver Pickup</p>
            <div className="chip-grid">
              <button
                type="button"
                className={`choice-btn ${fulfillment === "delivery" ? "active" : ""}`}
                aria-pressed={fulfillment === "delivery"}
                disabled={selectedPharmacy ? !selectedPharmacy.supports_delivery : false}
                onClick={() => setFulfillment("delivery")}
              >
                <IconTruck size={20} />
                <span>Delivery</span>
              </button>
              <button
                type="button"
                className={`choice-btn ${fulfillment === "pickup" ? "active" : ""}`}
                aria-pressed={fulfillment === "pickup"}
                onClick={() => setFulfillment("pickup")}
              >
                <IconPeople size={20} />
                <span>Caregiver Pickup</span>
              </button>
            </div>
          </div>

          {/* Step 4: Optional Note */}
          <div className="form-group" style={{ marginTop: 18 }}>
            <label className="form-label" htmlFor="pharmacy-order-note">
              Short note (optional)
            </label>
            <input
              id="pharmacy-order-note"
              type="text"
              className="form-input"
              maxLength={200}
              placeholder="Example: Please pack 1 strip of each."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {/* Step 5: Explicit confirmation */}
          <label className={`confirm-check-box ${confirmed ? "is-checked" : ""}`}>
            <input
              type="checkbox"
              className="med-checkbox-native"
              checked={confirmed}
              onChange={(e) => {
                setConfirmed(e.target.checked);
                setError("");
              }}
            />
            <span className="med-checkbox-box" aria-hidden="true">
              {confirmed && <IconCheck size={15} />}
            </span>
            <span className="confirm-check-text">
              I confirm this is a test order and no real medicine will be delivered.
            </span>
          </label>

          {error && (
            <div className="panel-alert" style={{ marginTop: 14 }} role="alert">
              <p className="alert-body">{error}</p>
            </div>
          )}

          <div className="btn-row" style={{ marginTop: 16 }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Back
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting ? "Sending..." : "Send Test Order"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
