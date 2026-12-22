import { useMemo, useState } from "react";
import {
  IconAlert,
  IconBell,
  IconCalendar,
  IconCheck,
  IconClock,
  IconEdit,
  IconMapPin,
  IconPlus,
  IconTrash,
} from "../ui/Icons";
import { ConfirmModal } from "../ui/shared";

export default function AppointmentsView({
  appointments = [],
  onCreateAppointment,
  onUpdateAppointment,
  onDeleteAppointment,
  onCheckAppointmentReminders,
}) {
  const [showAdd, setShowAdd] = useState(false);
  const [doctorName, setDoctorName] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [clinicName, setClinicName] = useState("");
  const [appointmentDate, setAppointmentDate] = useState("");
  const [appointmentTime, setAppointmentTime] = useState("10:30");
  const [details, setDetails] = useState("");

  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleTime, setRescheduleTime] = useState("");

  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);

  const upcoming = useMemo(
    () => appointments.filter((a) => a.status === "upcoming"),
    [appointments]
  );
  const history = useMemo(
    () => appointments.filter((a) => a.status !== "upcoming"),
    [appointments]
  );

  async function handleCreate(event) {
    event.preventDefault();
    if (!doctorName.trim() || !appointmentDate || !appointmentTime) {
      setError("Please enter doctor name, date, and time.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await onCreateAppointment({
        patient_id: "older_adult",
        doctor_name: doctorName.trim(),
        specialty: specialty.trim(),
        clinic_name: clinicName.trim(),
        appointment_date: appointmentDate,
        appointment_time: appointmentTime,
        details: details.trim(),
      });
      setDoctorName("");
      setSpecialty("");
      setClinicName("");
      setAppointmentDate("");
      setDetails("");
      setShowAdd(false);
      setNotice("Doctor appointment scheduled.");
    } catch (err) {
      setError(err?.message || "Could not schedule appointment.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRescheduleSubmit(event) {
    event.preventDefault();
    if (!rescheduleTarget || !rescheduleDate || !rescheduleTime) return;
    setBusyId(rescheduleTarget.id);
    setError("");
    setNotice("");
    try {
      await onUpdateAppointment(rescheduleTarget.id, {
        appointment_date: rescheduleDate,
        appointment_time: rescheduleTime,
      });
      setNotice(`Rescheduled ${rescheduleTarget.doctor_name} to ${rescheduleDate} at ${rescheduleTime}.`);
      setRescheduleTarget(null);
    } catch (err) {
      setError(err?.message || "Could not reschedule appointment.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleStatusUpdate(appt, status) {
    setBusyId(appt.id);
    setError("");
    setNotice("");
    try {
      await onUpdateAppointment(appt.id, { status });
      setNotice(`Appointment with ${appt.doctor_name} marked as ${status}.`);
    } catch (err) {
      setError(err?.message || "Could not update appointment.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCheckReminders() {
    setError("");
    setNotice("");
    try {
      const res = await onCheckAppointmentReminders();
      const count = Array.isArray(res) ? res.length : 0;
      setNotice(
        count > 0
          ? `Sent ${count} appointment reminder alert${count === 1 ? "" : "s"}.`
          : "All upcoming appointment reminders are up to date."
      );
    } catch (err) {
      setError(err?.message || "Could not check appointment reminders.");
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setBusyId(deleteTarget.id);
    try {
      await onDeleteAppointment(deleteTarget.id);
      setDeleteTarget(null);
      setNotice("Appointment removed.");
    } catch (err) {
      setError(err?.message || "Could not remove appointment.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="cc-stack view-enter">
      {/* Header Card */}
      <section className="cc-card-soft">
        <div className="cc-section-head" style={{ marginBottom: 6 }}>
          <div>
            <h2 className="font-serif" style={{ margin: 0, fontSize: "1.45rem" }}>
              Doctor Appointments
            </h2>
            <p style={{ margin: "4px 0 0", color: "var(--ink-secondary)", fontSize: "0.94rem" }}>
              {upcoming.length} upcoming visit{upcoming.length === 1 ? "" : "s"} · {history.length} past record
              {history.length === 1 ? "" : "s"}
            </p>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button type="button" className="cc-btn cc-btn-outline cc-btn-sm" onClick={handleCheckReminders}>
              <IconBell size={15} />
              <span>Check Reminders</span>
            </button>
            <button
              type="button"
              className="cc-btn cc-btn-primary cc-btn-sm"
              onClick={() => setShowAdd((v) => !v)}
            >
              <IconPlus size={15} />
              <span>{showAdd ? "Close Form" : "Book Appointment"}</span>
            </button>
          </div>
        </div>
      </section>

      {notice && (
        <div className="cc-notice cc-notice-ok" role="status">
          <IconCheck size={18} />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="cc-notice cc-notice-danger" role="alert">
          <IconAlert size={18} />
          <span>{error}</span>
        </div>
      )}

      {/* Booking Form */}
      {showAdd && (
        <form onSubmit={handleCreate} className="cc-card">
          <h3 className="cc-section-title" style={{ marginBottom: 14 }}>
            Schedule New Appointment
          </h3>
          <div className="cc-stack">
            <div className="cc-grid-2">
              <div className="cc-field">
                <label className="cc-label">Doctor Name</label>
                <input
                  className="cc-input"
                  placeholder="e.g. Dr. Kavita Rao"
                  value={doctorName}
                  onChange={(e) => setDoctorName(e.target.value)}
                  required
                />
              </div>
              <div className="cc-field">
                <label className="cc-label">Specialty</label>
                <input
                  className="cc-input"
                  placeholder="e.g. Cardiologist, General Physician"
                  value={specialty}
                  onChange={(e) => setSpecialty(e.target.value)}
                />
              </div>
              <div className="cc-field">
                <label className="cc-label">Clinic / Hospital</label>
                <input
                  className="cc-input"
                  placeholder="e.g. City Care Clinic"
                  value={clinicName}
                  onChange={(e) => setClinicName(e.target.value)}
                />
              </div>
              <div className="cc-grid-2">
                <div className="cc-field">
                  <label className="cc-label">Date</label>
                  <input
                    type="date"
                    className="cc-input"
                    value={appointmentDate}
                    onChange={(e) => setAppointmentDate(e.target.value)}
                    required
                  />
                </div>
                <div className="cc-field">
                  <label className="cc-label">Time</label>
                  <input
                    type="time"
                    className="cc-input"
                    value={appointmentTime}
                    onChange={(e) => setAppointmentTime(e.target.value)}
                    required
                  />
                </div>
              </div>
            </div>
            <div className="cc-field">
              <label className="cc-label">Visit Notes / Preparation</label>
              <input
                className="cc-input"
                placeholder="e.g. Carry blood pressure log and fasting sugar report"
                value={details}
                onChange={(e) => setDetails(e.target.value)}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="cc-btn cc-btn-outline" onClick={() => setShowAdd(false)}>
                Cancel
              </button>
              <button type="submit" className="cc-btn cc-btn-primary" disabled={saving}>
                {saving ? "Booking..." : "Save Appointment"}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Reschedule Form */}
      {rescheduleTarget && (
        <form onSubmit={handleRescheduleSubmit} className="cc-card-warm">
          <h3 className="cc-section-title" style={{ marginBottom: 10 }}>
            Reschedule: {rescheduleTarget.doctor_name}
          </h3>
          <div className="cc-grid-2">
            <div className="cc-field">
              <label className="cc-label">New Date</label>
              <input
                type="date"
                className="cc-input"
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
                required
              />
            </div>
            <div className="cc-field">
              <label className="cc-label">New Time</label>
              <input
                type="time"
                className="cc-input"
                value={rescheduleTime}
                onChange={(e) => setRescheduleTime(e.target.value)}
                required
              />
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 14 }}>
            <button
              type="button"
              className="cc-btn cc-btn-outline"
              onClick={() => setRescheduleTarget(null)}
            >
              Cancel
            </button>
            <button type="submit" className="cc-btn cc-btn-primary" disabled={busyId === rescheduleTarget.id}>
              {busyId === rescheduleTarget.id ? "Updating..." : "Confirm New Time"}
            </button>
          </div>
        </form>
      )}

      {/* Upcoming Appointments */}
      <section className="cc-card" aria-label="Upcoming appointments">
        <div className="cc-section-head">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <IconCalendar size={19} />
            <h3 className="cc-section-title">Upcoming Appointments</h3>
          </div>
        </div>

        {upcoming.length === 0 ? (
          <p style={{ margin: 0, color: "var(--ink-muted)" }}>
            No upcoming appointments scheduled. Tap &ldquo;Book Appointment&rdquo; above to add one.
          </p>
        ) : (
          <div className="cc-stack">
            {upcoming.map((appt) => (
              <div key={appt.id} className="cc-card-warm" style={{ padding: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <p style={{ margin: 0, fontWeight: 700, fontSize: "1.05rem" }}>{appt.doctor_name}</p>
                      {appt.specialty && <span className="cc-badge cc-badge-info">{appt.specialty}</span>}
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 14, marginTop: 6, fontSize: "0.9rem", color: "var(--ink-secondary)" }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                        <IconCalendar size={14} />
                        {appt.appointment_date}
                      </span>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                        <IconClock size={14} />
                        {appt.appointment_time}
                      </span>
                      {appt.clinic_name && (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                          <IconMapPin size={14} />
                          {appt.clinic_name}
                        </span>
                      )}
                    </div>
                    {appt.details && (
                      <p style={{ margin: "8px 0 0", fontSize: "0.9rem", color: "var(--ink-primary)" }}>
                        {appt.details}
                      </p>
                    )}
                  </div>

                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    <button
                      type="button"
                      className="cc-btn cc-btn-secondary cc-btn-sm"
                      disabled={busyId === appt.id}
                      onClick={() => handleStatusUpdate(appt, "completed")}
                    >
                      <IconCheck size={14} />
                      <span>Completed</span>
                    </button>
                    <button
                      type="button"
                      className="cc-btn cc-btn-outline cc-btn-sm"
                      onClick={() => {
                        setRescheduleTarget(appt);
                        setRescheduleDate(appt.appointment_date || "");
                        setRescheduleTime(appt.appointment_time || "10:30");
                      }}
                    >
                      <IconEdit size={14} />
                      <span>Reschedule</span>
                    </button>
                    <button
                      type="button"
                      className="cc-btn cc-btn-outline cc-btn-sm"
                      onClick={() => setDeleteTarget(appt)}
                      aria-label={`Delete appointment with ${appt.doctor_name}`}
                    >
                      <IconTrash size={14} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Appointment History */}
      {history.length > 0 && (
        <section className="cc-card" aria-label="Appointment history">
          <div className="cc-section-head">
            <h3 className="cc-section-title">Appointment History</h3>
          </div>
          <div>
            {history.map((appt) => (
              <div key={appt.id} className="cc-list-row">
                <div>
                  <p style={{ margin: 0, fontWeight: 700 }}>{appt.doctor_name}</p>
                  <p style={{ margin: "2px 0 0", fontSize: "0.86rem", color: "var(--ink-secondary)" }}>
                    {appt.appointment_date} at {appt.appointment_time}
                    {appt.clinic_name ? ` · ${appt.clinic_name}` : ""}
                  </p>
                </div>
                <span
                  className={`cc-badge ${
                    appt.status === "completed" ? "cc-badge-ok" : "cc-badge-neutral"
                  }`}
                >
                  {appt.status}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Appointment"
        message={`Remove the appointment with ${deleteTarget?.doctor_name} on ${deleteTarget?.appointment_date}?`}
        confirmLabel="Delete"
        danger
        busy={busyId === deleteTarget?.id}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
