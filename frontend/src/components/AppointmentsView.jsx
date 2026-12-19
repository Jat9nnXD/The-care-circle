import { useMemo, useState } from "react";
import {
  IconAlert,
  IconBell,
  IconCalendar,
  IconCheck,
  IconPlus,
  IconTrash,
} from "./Icons";
import { ConfirmModal } from "./shared";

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

  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);

  const upcoming = useMemo(
    () => appointments.filter((a) => a.status === "upcoming"),
    [appointments]
  );
  const previous = useMemo(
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
      setNotice("Doctor appointment saved.");
    } catch (err) {
      setError(err?.message || "Could not create appointment.");
    } finally {
      setSaving(false);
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
      const reminded = await onCheckAppointmentReminders();
      if (Array.isArray(reminded) && reminded.length > 0) {
        setNotice(`Sent reminders for ${reminded.length} upcoming appointment(s).`);
      } else {
        setNotice("No new appointment reminders due today or tomorrow.");
      }
    } catch (err) {
      setError(err?.message || "Could not check appointment reminders.");
    }
  }

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <p className="section-label">Doctor Visits</p>
          <h1 className="page-heading">Appointments</h1>
          <p className="page-lead">
            {upcoming.length} upcoming · {previous.length} previous
          </p>
        </div>
        <div className="row-actions">
          <button type="button" className="btn-outline-sm" onClick={handleCheckReminders}>
            <IconBell size={15} />
            <span>Check Reminders</span>
          </button>
          <button
            type="button"
            className="btn btn-primary btn-compact"
            onClick={() => setShowAdd((prev) => !prev)}
          >
            <IconPlus size={16} />
            <span>{showAdd ? "Close Form" : "Add Appointment"}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="notice notice-danger" role="alert">
          <IconAlert size={16} />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="notice notice-ok" role="status">
          <IconCheck size={16} />
          <span>{notice}</span>
        </div>
      )}

      {showAdd && (
        <form className="panel stack" onSubmit={handleCreate}>
          <h2 className="panel-title">New Doctor Appointment</h2>
          <div className="form-grid-2">
            <label className="field">
              <span className="field-label">Doctor Name</span>
              <input
                className="input"
                value={doctorName}
                onChange={(e) => setDoctorName(e.target.value)}
                placeholder="e.g., Dr. Arvind Kulkarni"
                required
              />
            </label>
            <label className="field">
              <span className="field-label">Specialty</span>
              <input
                className="input"
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                placeholder="e.g., Cardiology"
              />
            </label>
            <label className="field">
              <span className="field-label">Clinic / Hospital</span>
              <input
                className="input"
                value={clinicName}
                onChange={(e) => setClinicName(e.target.value)}
                placeholder="e.g., City Heart & Medicine Clinic"
              />
            </label>
            <label className="field">
              <span className="field-label">Date</span>
              <input
                type="date"
                className="input"
                value={appointmentDate}
                onChange={(e) => setAppointmentDate(e.target.value)}
                required
              />
            </label>
            <label className="field">
              <span className="field-label">Time</span>
              <input
                type="time"
                className="input"
                value={appointmentTime}
                onChange={(e) => setAppointmentTime(e.target.value)}
                required
              />
            </label>
          </div>
          <label className="field">
            <span className="field-label">Appointment Details / Notes</span>
            <textarea
              className="textarea"
              rows={2}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Reports to carry, fasting instructions, or symptoms to discuss..."
            />
          </label>
          <div className="row-actions">
            <button type="submit" className="btn btn-primary btn-compact" disabled={saving}>
              {saving ? "Saving..." : "Save Appointment"}
            </button>
          </div>
        </form>
      )}

      {/* Upcoming Appointments */}
      <section className="panel stack-sm">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Upcoming Appointments</h2>
            <p className="panel-sub">Scheduled doctor visits and reminders</p>
          </div>
          <IconCalendar size={18} />
        </div>
        {upcoming.length === 0 ? (
          <div className="empty-state">No upcoming appointments scheduled.</div>
        ) : (
          upcoming.map((appt) => (
            <article key={appt.id} className="row-card">
              <div className="row-between" style={{ alignItems: "flex-start" }}>
                <div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                    <h3 className="row-title" style={{ fontSize: "1.06rem" }}>{appt.doctor_name}</h3>
                    <span className="badge badge-blue">Upcoming</span>
                    {appt.reminder_sent && <span className="badge badge-ok">Reminder Sent</span>}
                  </div>
                  <p className="row-meta tabular" style={{ marginTop: 4 }}>
                    <strong>{appt.appointment_date}</strong> at <strong>{appt.appointment_time}</strong>
                    {appt.clinic_name ? ` · ${appt.clinic_name}` : ""}
                    {appt.specialty ? ` (${appt.specialty})` : ""}
                  </p>
                  {appt.details && (
                    <p className="field-note" style={{ marginTop: 4 }}>{appt.details}</p>
                  )}
                </div>
                <div className="row-actions">
                  <button
                    type="button"
                    className="btn-outline-sm"
                    disabled={busyId === appt.id}
                    onClick={() => handleStatusUpdate(appt, "completed")}
                  >
                    <IconCheck size={15} />
                    <span>Completed</span>
                  </button>
                  <button
                    type="button"
                    className="btn-ghost-sm"
                    aria-label={`Delete appointment with ${appt.doctor_name}`}
                    onClick={() => setDeleteTarget(appt)}
                  >
                    <IconTrash size={16} />
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </section>

      {/* Previous Appointments */}
      <section className="panel stack-sm">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">Previous Appointments</h2>
            <p className="panel-sub">Completed and cancelled visits</p>
          </div>
        </div>
        {previous.length === 0 ? (
          <div className="empty-state">No previous appointments recorded.</div>
        ) : (
          previous.map((appt) => (
            <article key={appt.id} className="row-card">
              <div className="row-between">
                <div>
                  <p className="row-title">{appt.doctor_name}</p>
                  <p className="row-meta tabular">
                    {appt.appointment_date} at {appt.appointment_time}
                    {appt.clinic_name ? ` · ${appt.clinic_name}` : ""}
                  </p>
                  {appt.details && <p className="field-note" style={{ marginTop: 3 }}>{appt.details}</p>}
                </div>
                <div className="row-actions">
                  <span className={`badge ${appt.status === "completed" ? "badge-ok" : "badge-warn"}`}>
                    {appt.status}
                  </span>
                  <button
                    type="button"
                    className="btn-ghost-sm"
                    aria-label={`Delete appointment with ${appt.doctor_name}`}
                    onClick={() => setDeleteTarget(appt)}
                  >
                    <IconTrash size={15} />
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </section>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Appointment?"
        message={
          deleteTarget
            ? `Remove the appointment with ${deleteTarget.doctor_name} on ${deleteTarget.appointment_date}?`
            : ""
        }
        confirmLabel="Delete"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          const target = deleteTarget;
          setDeleteTarget(null);
          if (target) {
            await onDeleteAppointment(target.id);
          }
        }}
      />
    </div>
  );
}
