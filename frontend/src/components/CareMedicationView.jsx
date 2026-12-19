import { useMemo, useState } from "react";
import {
  IconAlert,
  IconBell,
  IconCheck,
  IconClock,
  IconMedical,
  IconPill,
  IconPlus,
  IconStore,
  IconTrash,
} from "./Icons";
import PharmacyOrderList from "./PharmacyOrderList";
import PharmacyOrderPanel from "./PharmacyOrderPanel";
import {
  AuthorisedPeopleSection,
  ConfirmModal,
  MedicalSummaryCards,
} from "./shared";
import { formatRelativeTime, formatTimeShort } from "../utils/format";

export default function CareMedicationView({
  user,
  medical,
  medications = [],
  medicationLogs = [],
  authorisedPeople = [],
  pharmacies = [],
  pharmacyOrders = [],
  pharmacyOffline = false,
  updatingOrderId = null,
  pharmacyOrderErrors = {},
  onLogMedication,
  onCreateMedication,
  onDeleteMedication,
  onCheckMissedMedications,
  onAddAuthorisedPerson,
  onDeleteAuthorisedPerson,
  onPlacePharmacyOrder,
  onAdvancePharmacyOrder,
}) {
  const canManagePrescriptions = user.role === "family" || user.role === "caregiver";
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

  async function handleToggleTaken(med) {
    const nextStatus = med.today_status === "taken" ? "skipped" : "taken";
    setBusyMedId(med.id);
    setMedError("");
    setMedNotice("");
    try {
      await onLogMedication(med.id, {
        status: nextStatus,
        confirmed_by: user.name,
        note: nextStatus === "taken" ? `Confirmed by ${user.name}` : "Unmarked",
      });
      setMedNotice(
        nextStatus === "taken"
          ? `Recorded ${med.name} as taken.`
          : `Updated ${med.name} status.`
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
      setMedError("Please enter medication name and dosage.");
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
        frequency: frequency.trim(),
        schedule_time: scheduleTime.trim(),
        schedule_label: scheduleLabel.trim(),
        purpose: purpose.trim(),
        instructions: instructions.trim(),
        is_critical: isCritical,
        prescribed_by: medical?.primary_doctor || "Dr. Arvind Kulkarni",
      });
      setName("");
      setDosage("");
      setPurpose("");
      setInstructions("");
      setShowAddForm(false);
      setMedNotice("Prescribed medication added to schedule.");
    } catch (err) {
      setMedError(err?.message || "Could not save medication.");
    } finally {
      setSavingMed(false);
    }
  }

  async function handleCheckMissed() {
    setMedError("");
    setMedNotice("");
    try {
      const missed = await onCheckMissedMedications();
      if (Array.isArray(missed) && missed.length > 0) {
        setMedNotice(
          `${missed.length} missed critical dose(s) detected. Caregiver and family have been notified.`
        );
      } else {
        setMedNotice("No new missed critical medications right now.");
      }
    } catch (err) {
      setMedError(err?.message || "Could not run missed-dose check.");
    }
  }

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <p className="section-label">Care &amp; Medication</p>
          <h1 className="page-heading">Daily Medication Schedule</h1>
          <p className="page-lead">
            {takenCount} of {medications.length} prescribed medicines confirmed taken today
            {missedCount > 0 ? ` · ${missedCount} missed` : ""}.
          </p>
        </div>
        <div className="row-actions">
          <button
            type="button"
            className="btn-outline-sm"
            onClick={handleCheckMissed}
          >
            <IconBell size={15} />
            <span>Check Missed Doses</span>
          </button>
          {canManagePrescriptions && (
            <button
              type="button"
              className="btn btn-primary btn-compact"
              onClick={() => setShowAddForm((prev) => !prev)}
            >
              <IconPlus size={16} />
              <span>{showAddForm ? "Close Form" : "Add Medication"}</span>
            </button>
          )}
        </div>
      </div>

      {medError && (
        <div className="notice notice-danger" role="alert">
          <IconAlert size={16} />
          <span>{medError}</span>
        </div>
      )}
      {medNotice && (
        <div className="notice notice-ok" role="status">
          <IconCheck size={16} />
          <span>{medNotice}</span>
        </div>
      )}

      {showAddForm && canManagePrescriptions && (
        <form className="panel stack" onSubmit={handleAddMedication}>
          <h2 className="panel-title">Add Prescribed Medication</h2>
          <p className="field-note">
            Only add medications from a doctor&apos;s verified prescription.
          </p>
          <div className="form-grid-2">
            <label className="field">
              <span className="field-label">Medicine Name</span>
              <input
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Amlodipine 5 mg"
                required
              />
            </label>
            <label className="field">
              <span className="field-label">Dosage</span>
              <input
                className="input"
                value={dosage}
                onChange={(e) => setDosage(e.target.value)}
                placeholder="e.g., 1 tablet"
                required
              />
            </label>
            <label className="field">
              <span className="field-label">Schedule Time (24h)</span>
              <input
                type="time"
                className="input"
                value={scheduleTime}
                onChange={(e) => setScheduleTime(e.target.value)}
                required
              />
            </label>
            <label className="field">
              <span className="field-label">Frequency</span>
              <input
                className="input"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                placeholder="e.g., Once daily"
                required
              />
            </label>
            <label className="field">
              <span className="field-label">Schedule Note</span>
              <input
                className="input"
                value={scheduleLabel}
                onChange={(e) => setScheduleLabel(e.target.value)}
                placeholder="Morning · After breakfast"
                required
              />
            </label>
            <label className="field">
              <span className="field-label">Purpose</span>
              <input
                className="input"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="e.g., Blood pressure"
              />
            </label>
          </div>
          <label className="field">
            <span className="field-label">Instructions</span>
            <input
              className="input"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="e.g., Take with water after breakfast"
            />
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: "0.95rem" }}>
            <input
              type="checkbox"
              checked={isCritical}
              onChange={(e) => setIsCritical(e.target.checked)}
            />
            <span>Critical daily medicine (notify caregiver if missed)</span>
          </label>
          <div className="row-actions">
            <button type="submit" className="btn btn-primary btn-compact" disabled={savingMed}>
              {savingMed ? "Saving..." : "Save Prescription"}
            </button>
          </div>
        </form>
      )}

      {/* Today's Medication Cards */}
      <section className="stack-sm" aria-label="Today's medications">
        {medications.length === 0 ? (
          <div className="panel empty-state">
            No prescribed medications recorded yet.
          </div>
        ) : (
          medications.map((med) => {
            const isTaken = med.today_status === "taken";
            const isMissed = med.today_status === "missed";
            return (
              <article key={med.id} className="panel" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                <div className="row-between" style={{ alignItems: "flex-start" }}>
                  <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                    <div
                      className="brand-mark"
                      style={{
                        width: 40,
                        height: 40,
                        background: isTaken ? "var(--ok-bg)" : isMissed ? "var(--alert-bg)" : "var(--tint)",
                        color: isTaken ? "var(--ok)" : isMissed ? "var(--alert)" : "var(--brand)",
                      }}
                    >
                      <IconPill size={20} />
                    </div>
                    <div>
                      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                        <h3 className="row-title" style={{ fontSize: "1.12rem" }}>{med.name}</h3>
                        <span className={`badge ${isTaken ? "badge-ok" : isMissed ? "badge-alert" : "badge-warn"}`}>
                          {isTaken ? "Taken" : isMissed ? "Missed" : "Pending"}
                        </span>
                        {med.is_critical && <span className="badge badge-blue">Critical</span>}
                      </div>
                      <p className="row-meta" style={{ fontSize: "0.96rem", marginTop: 4 }}>
                        <strong className="tabular">{med.schedule_time}</strong> · {med.schedule_label} · {med.dosage} ({med.frequency})
                      </p>
                      {(med.purpose || med.instructions) && (
                        <p className="field-note" style={{ marginTop: 4 }}>
                          {[med.purpose, med.instructions].filter(Boolean).join(" — ")}
                        </p>
                      )}
                      {med.taken_at && (
                        <p className="field-note tabular" style={{ marginTop: 2 }}>
                          Confirmed at {formatTimeShort(med.taken_at)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="row-actions">
                    <button
                      type="button"
                      className={`btn btn-compact ${isTaken ? "btn-secondary" : "btn-primary"}`}
                      onClick={() => handleToggleTaken(med)}
                      disabled={busyMedId === med.id}
                      style={{ minHeight: 48, minWidth: 148 }}
                    >
                      <IconCheck size={17} />
                      <span>
                        {busyMedId === med.id
                          ? "Saving..."
                          : isTaken
                            ? "Taken ✓"
                            : "Mark as Taken"}
                      </span>
                    </button>
                    {canManagePrescriptions && (
                      <button
                        type="button"
                        className="btn-ghost-sm"
                        aria-label={`Remove ${med.name}`}
                        onClick={() => setDeleteTarget(med)}
                      >
                        <IconTrash size={16} />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })
        )}
      </section>

      {/* Recent Medication Logs */}
      {medicationLogs.length > 0 && (
        <section className="panel stack-sm">
          <div className="panel-head">
            <div>
              <h2 className="panel-title">Recent Medication History</h2>
              <p className="panel-sub">Persisted in Care Circle database</p>
            </div>
            <IconClock size={18} />
          </div>
          {medicationLogs.slice(0, 6).map((log) => {
            const med = medications.find((m) => m.id === log.medication_id);
            return (
              <div key={log.id} className="row-card">
                <div className="row-between">
                  <div>
                    <p className="row-title">{med?.name || log.medication_id}</p>
                    <p className="row-meta">
                      {log.log_date} · Confirmed by {log.confirmed_by}
                      {log.note ? ` · ${log.note}` : ""}
                    </p>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <span className={`badge ${log.status === "taken" ? "badge-ok" : log.status === "missed" ? "badge-alert" : "badge-warn"}`}>
                      {log.status}
                    </span>
                    <p className="field-note tabular" style={{ marginTop: 4 }}>
                      {formatRelativeTime(log.created_at)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Medical Summary & Test Pharmacy */}
      <section className="stack-sm">
        <div className="row-between">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <IconMedical size={18} />
            <h2 className="panel-title">Verified Medical Summary</h2>
          </div>
          <button
            type="button"
            className="btn-outline-sm"
            onClick={() => setShowPharmacy((prev) => !prev)}
          >
            <IconStore size={15} />
            <span>{showPharmacy ? "Hide Test Pharmacy" : "Order Medicines (Test)"}</span>
          </button>
        </div>
        <MedicalSummaryCards medical={medical} />
      </section>

      {showPharmacy && (
        <section className="stack">
          <PharmacyOrderPanel
            pharmacies={pharmacies}
            defaultMedicines={medications.map((m) => m.name)}
            offline={pharmacyOffline}
            onPlaceOrder={onPlacePharmacyOrder}
          />
          <PharmacyOrderList
            orders={pharmacyOrders}
            updatingOrderId={updatingOrderId}
            orderErrors={pharmacyOrderErrors}
            onAdvanceOrder={onAdvancePharmacyOrder}
            canAdvance
          />
        </section>
      )}

      <AuthorisedPeopleSection
        people={authorisedPeople}
        canManage={user.role !== "caregiver"}
        onAddPerson={onAddAuthorisedPerson}
        onDeletePerson={onDeleteAuthorisedPerson}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Remove Prescribed Medication?"
        message={
          deleteTarget
            ? `Are you sure you want to remove ${deleteTarget.name} from the medication schedule?`
            : ""
        }
        confirmLabel="Remove"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          const target = deleteTarget;
          setDeleteTarget(null);
          if (target) {
            await onDeleteMedication(target.id);
          }
        }}
      />
    </div>
  );
}
