import { useMemo, useState } from "react";
import {
  IconAlert,
  IconBell,
  IconCheck,
  IconClock,
  IconPill,
  IconPlus,
  IconStore,
  IconTrash,
} from "../ui/Icons";
import PharmacyOrderList from "../pharmacy/PharmacyOrderList";
import PharmacyOrderPanel from "../pharmacy/PharmacyOrderPanel";
import { ConfirmModal, MedicalSummaryCards } from "../ui/shared";
import { formatRelativeTime } from "../../utils/format";

const MED_STATUS_META = {
  taken: { label: "Taken", cls: "cc-badge-ok" },
  missed: { label: "Missed", cls: "cc-badge-alert" },
  pending: { label: "Pending", cls: "cc-badge-warn" },
  skipped: { label: "Pending", cls: "cc-badge-warn" },
};

export default function CareMedicationView({
  user,
  medical,
  medications = [],
  medicationLogs = [],
  pharmacies = [],
  pharmacyOrders = [],
  pharmacyOffline = false,
  updatingOrderId = null,
  pharmacyOrderErrors = {},
  onLogMedication,
  onCreateMedication,
  onDeleteMedication,
  onCheckMissedMedications,
  onPlacePharmacyOrder,
  onAdvancePharmacyOrder,
}) {
  const canManage = user.role === "family" || user.role === "caregiver";
  const [busyMedId, setBusyMedId] = useState(null);
  const [medNotice, setMedNotice] = useState("");
  const [medError, setMedError] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [showPharmacy, setShowPharmacy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [name, setName] = useState("");
  const [dosage, setDosage] = useState("");
  const [frequency, setFrequency] = useState("Once daily");
  const [scheduleTime, setScheduleTime] = useState("09:00");
  const [scheduleLabel, setScheduleLabel] = useState("Morning · After breakfast");
  const [purpose, setPurpose] = useState("");
  const [instructions, setInstructions] = useState("");
  const [isCritical, setIsCritical] = useState(true);
  const [savingMed, setSavingMed] = useState(false);

  const takenCount = useMemo(
    () => medications.filter((m) => m.today_status === "taken").length,
    [medications]
  );
  const missedCount = useMemo(
    () => medications.filter((m) => m.today_status === "missed").length,
    [medications]
  );
  const pendingCount = useMemo(
    () => medications.filter((m) => m.today_status !== "taken" && m.today_status !== "missed").length,
    [medications]
  );

  async function handleToggleTaken(med) {
    const nextStatus = med.today_status === "taken" ? "skipped" : "taken";
    setBusyMedId(med.id);
    setMedError("");
    setMedNotice("");
    try {
      await onLogMedication(med.id, {
        status: nextStatus,
        confirmed_by: user.name,
        note: nextStatus === "taken" ? `Confirmed by ${user.name}` : "Marked pending",
      });
      setMedNotice(
        nextStatus === "taken"
          ? `Recorded ${med.name} as taken.`
          : `Updated ${med.name} to pending.`
      );
    } catch (err) {
      setMedError(err?.message || "Could not update medication status.");
    } finally {
      setBusyMedId(null);
    }
  }

  async function handleAddMedication(event) {
    event.preventDefault();
    if (!name.trim() || !dosage.trim()) {
      setMedError("Please enter medicine name and dosage.");
      return;
    }
    setSavingMed(true);
    setMedError("");
    setMedNotice("");
    try {
      await onCreateMedication({
        patient_id: "older_adult",
        name: name.trim(),
        dosage: dosage.trim(),
        frequency: frequency.trim() || "Once daily",
        schedule_time: scheduleTime,
        schedule_label: scheduleLabel.trim(),
        purpose: purpose.trim(),
        instructions: instructions.trim(),
        is_critical: isCritical,
      });
      setName("");
      setDosage("");
      setPurpose("");
      setInstructions("");
      setShowAddForm(false);
      setMedNotice("Medication added to schedule.");
    } catch (err) {
      setMedError(err?.message || "Could not add medication.");
    } finally {
      setSavingMed(false);
    }
  }

  async function handleCheckMissed() {
    setMedError("");
    setMedNotice("");
    try {
      const created = await onCheckMissedMedications();
      const count = Array.isArray(created) ? created.length : 0;
      setMedNotice(
        count > 0
          ? `Detected ${count} missed medication${count === 1 ? "" : "s"} and notified Care Circle.`
          : "No missed medications detected right now."
      );
    } catch (err) {
      setMedError(err?.message || "Could not check missed medications.");
    }
  }

  async function confirmDeleteMed() {
    if (!deleteTarget) return;
    setBusyMedId(deleteTarget.id);
    try {
      await onDeleteMedication(deleteTarget.id);
      setDeleteTarget(null);
      setMedNotice("Medication removed.");
    } catch (err) {
      setMedError(err?.message || "Could not remove medication.");
    } finally {
      setBusyMedId(null);
    }
  }

  return (
    <div className="cc-stack view-enter">
      {/* Medication Summary Header */}
      <section className="cc-card-soft">
        <div className="cc-section-head" style={{ marginBottom: 8 }}>
          <div>
            <h2 className="font-serif" style={{ margin: 0, fontSize: "1.45rem" }}>
              Daily Medication Schedule
            </h2>
            <p style={{ margin: "4px 0 0", color: "var(--ink-secondary)", fontSize: "0.94rem" }}>
              {takenCount} taken · {pendingCount} pending · {missedCount} missed today
            </p>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button
              type="button"
              className="cc-btn cc-btn-outline cc-btn-sm cc-btn-pill"
              style={{ whiteSpace: "nowrap" }}
              onClick={handleCheckMissed}
            >
              <IconBell size={15} />
              <span>Check Missed</span>
            </button>
            <button
              type="button"
              className="cc-btn cc-btn-secondary cc-btn-sm cc-btn-pill"
              style={{ whiteSpace: "nowrap" }}
              onClick={() => setShowPharmacy((v) => !v)}
            >
              <IconStore size={15} />
              <span>{showPharmacy ? "Hide Pharmacy" : "Order Refill"}</span>
            </button>
            {canManage && (
              <button
                type="button"
                className="cc-btn cc-btn-primary cc-btn-sm cc-btn-pill"
                style={{ whiteSpace: "nowrap" }}
                onClick={() => setShowAddForm((v) => !v)}
              >
                <IconPlus size={15} />
                <span>{showAddForm ? "Close Form" : "Add Medicine"}</span>
              </button>
            )}
          </div>
        </div>
        <p style={{ margin: 0, fontSize: "0.82rem", color: "var(--ink-muted)" }}>
          Always follow your doctor&apos;s prescribed dosage. Care Circle only displays recorded instructions.
        </p>
      </section>

      {medNotice && (
        <div className="cc-notice cc-notice-ok" role="status">
          <IconCheck size={18} />
          <span>{medNotice}</span>
        </div>
      )}
      {medError && (
        <div className="cc-notice cc-notice-danger" role="alert">
          <IconAlert size={18} />
          <span>{medError}</span>
        </div>
      )}

      {/* Add Medication Form (Caregiver / Family) */}
      {showAddForm && canManage && (
        <form onSubmit={handleAddMedication} className="cc-card">
          <h3 className="cc-section-title" style={{ marginBottom: 14 }}>
            Add Prescribed Medication
          </h3>
          <div className="cc-stack">
            <div className="cc-grid-2">
              <div className="cc-field">
                <label className="cc-label">Medicine Name</label>
                <input
                  className="cc-input"
                  placeholder="e.g. Amlodipine"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <div className="cc-field">
                <label className="cc-label">Dosage</label>
                <input
                  className="cc-input"
                  placeholder="e.g. 5 mg · 1 tablet"
                  value={dosage}
                  onChange={(e) => setDosage(e.target.value)}
                  required
                />
              </div>
              <div className="cc-field">
                <label className="cc-label">Scheduled Time</label>
                <input
                  type="time"
                  className="cc-input"
                  value={scheduleTime}
                  onChange={(e) => setScheduleTime(e.target.value)}
                />
              </div>
              <div className="cc-field">
                <label className="cc-label">When to Take</label>
                <input
                  className="cc-input"
                  placeholder="e.g. Morning · After breakfast"
                  value={scheduleLabel}
                  onChange={(e) => setScheduleLabel(e.target.value)}
                />
              </div>
              <div className="cc-field">
                <label className="cc-label">Frequency</label>
                <input
                  className="cc-input"
                  value={frequency}
                  onChange={(e) => setFrequency(e.target.value)}
                />
              </div>
              <div className="cc-field">
                <label className="cc-label">Recorded Purpose</label>
                <input
                  className="cc-input"
                  placeholder="e.g. Blood pressure"
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                />
              </div>
            </div>
            <div className="cc-field">
              <label className="cc-label">Doctor&apos;s Instructions (verbatim)</label>
              <input
                className="cc-input"
                placeholder="e.g. Take with water after breakfast"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
              />
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.92rem" }}>
              <input
                type="checkbox"
                checked={isCritical}
                onChange={(e) => setIsCritical(e.target.checked)}
              />
              <span>Critical medicine (notify caregiver if missed)</span>
            </label>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="cc-btn cc-btn-outline" onClick={() => setShowAddForm(false)}>
                Cancel
              </button>
              <button type="submit" className="cc-btn cc-btn-primary" disabled={savingMed}>
                {savingMed ? "Saving..." : "Save Medicine"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Medication Cards */}
      <section className="cc-card" aria-label="Medications list">
        <div className="cc-section-head">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <IconPill size={19} />
            <h3 className="cc-section-title">Scheduled Medicines</h3>
          </div>
        </div>

        {medications.length === 0 ? (
          <p style={{ margin: 0, color: "var(--ink-muted)" }}>
            No medications recorded yet.
          </p>
        ) : (
          <div className="cc-stack">
            {medications.map((med) => {
              const statusKey = med.today_status || "pending";
              const meta = MED_STATUS_META[statusKey] || MED_STATUS_META.pending;
              const isTaken = statusKey === "taken";

              return (
                <div
                  key={med.id}
                  className={isTaken ? "cc-card-soft" : "cc-card-warm"}
                  style={{ padding: 16 }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                    <div style={{ minWidth: 0, flex: "1 1 220px" }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <p style={{ margin: 0, fontWeight: 700, fontSize: "1.08rem" }}>
                          {med.name}
                        </p>
                        <span className={`cc-badge ${meta.cls}`}>{meta.label}</span>
                        {med.is_critical && (
                          <span className="cc-badge cc-badge-neutral">Critical</span>
                        )}
                      </div>

                      <p style={{ margin: "4px 0 0", fontWeight: 600, fontSize: "0.94rem", color: "var(--green-primary)" }}>
                        {med.dosage} {med.frequency ? `· ${med.frequency}` : ""}
                      </p>

                      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 6, fontSize: "0.88rem", color: "var(--ink-secondary)" }}>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                          <IconClock size={14} />
                          {med.schedule_time} {med.schedule_label ? `(${med.schedule_label})` : ""}
                        </span>
                        {med.purpose && <span>Purpose: {med.purpose}</span>}
                      </div>

                      {med.instructions && (
                        <p style={{ margin: "6px 0 0", fontSize: "0.88rem", color: "var(--ink-primary)" }}>
                          Instructions: {med.instructions}
                        </p>
                      )}
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                      <button
                        type="button"
                        className={`cc-btn ${isTaken ? "cc-btn-outline" : "cc-btn-primary"}`}
                        disabled={busyMedId === med.id}
                        onClick={() => handleToggleTaken(med)}
                      >
                        <IconCheck size={17} />
                        <span>{isTaken ? "Taken (Undo)" : "Mark Taken"}</span>
                      </button>

                      {canManage && (
                        <button
                          type="button"
                          className="cc-btn cc-btn-outline"
                          onClick={() => setDeleteTarget(med)}
                          aria-label={`Delete ${med.name}`}
                        >
                          <IconTrash size={16} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Pharmacy Ordering (Preserved) */}
      {showPharmacy && (
        <section className="cc-card" aria-label="Test Pharmacy Refills">
          <PharmacyOrderPanel
            pharmacies={pharmacies}
            medicines={medical?.medicines || []}
            offline={pharmacyOffline}
            onSubmitOrder={onPlacePharmacyOrder}
          />
          <div style={{ marginTop: 18 }}>
            <PharmacyOrderList
              orders={pharmacyOrders}
              pharmacies={pharmacies}
              updatingOrderId={updatingOrderId}
              orderErrors={pharmacyOrderErrors}
              onAdvanceOrder={onAdvancePharmacyOrder}
            />
          </div>
        </section>
      )}

      {/* Medication History */}
      <section className="cc-card" aria-label="Medication history">
        <div className="cc-section-head">
          <h3 className="cc-section-title">Medication History</h3>
        </div>
        {medicationLogs.length === 0 ? (
          <p style={{ margin: 0, color: "var(--ink-muted)" }}>
            No medication logs recorded yet today.
          </p>
        ) : (
          <div>
            {medicationLogs.slice(0, 10).map((log) => {
              const confirmedLabel = log.confirmed_by ? `Confirmed by ${log.confirmed_by}` : "";
              const showNote =
                log.note && log.note.trim().toLowerCase() !== confirmedLabel.trim().toLowerCase();
              return (
              <div key={log.id} className="cc-list-row">
                <div>
                  <p style={{ margin: 0, fontWeight: 600 }}>
                    {log.medication_name || "Medication"} — {log.status}
                  </p>
                  <p style={{ margin: "2px 0 0", fontSize: "0.84rem", color: "var(--ink-secondary)" }}>
                    {confirmedLabel}
                    {showNote ? `${confirmedLabel ? " · " : ""}${log.note}` : ""}
                  </p>
                </div>
                <span style={{ fontSize: "0.8rem", color: "var(--ink-muted)", whiteSpace: "nowrap" }}>
                  {formatRelativeTime(log.logged_at || log.created_at)}
                </span>
              </div>
              );
            })}
          </div>
        )}
      </section>

      <MedicalSummaryCards medical={medical} />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remove Medication"
        message={`Remove ${deleteTarget?.name} from the medication schedule?`}
        confirmLabel="Remove"
        danger
        busy={busyMedId === deleteTarget?.id}
        onConfirm={confirmDeleteMed}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
