/* Shared status metadata, date/time helpers, and snake_case normalizers */

export const REQUEST_STATUS_META = {
  pending: { label: "Waiting", cls: "badge-warn" },
  assigned: { label: "Assigned", cls: "badge-blue" },
  accepted: { label: "In Progress", cls: "badge-blue" },
  completed: { label: "Completed", cls: "badge-ok" },
  escalated: { label: "Escalated", cls: "badge-alert" },
};

export const ORDER_STATUS_META = {
  sent: { label: "Sent", cls: "badge-warn" },
  confirmed: { label: "Confirmed", cls: "badge-blue" },
  preparing: { label: "Preparing", cls: "badge-blue" },
  ready: { label: "Ready", cls: "badge-ok" },
  delivered: { label: "Delivered", cls: "badge-ok" },
  cancelled: { label: "Cancelled", cls: "badge-alert" },
};

export function getTimeGreeting(date = new Date()) {
  const hour = date.getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function getTodayKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function formatTimeShort(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatRelativeTime(value) {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return String(value);
  }

  const diffSeconds = Math.round((Date.now() - parsed.getTime()) / 1000);
  if (diffSeconds < 0) return formatTimeShort(value);
  if (diffSeconds < 45) return "Just now";
  if (diffSeconds < 90) return "1m ago";

  const diffMinutes = Math.round(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.round(diffHours / 24);
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;

  return formatTimeShort(value);
}

export function normalizeRequest(req) {
  if (!req || typeof req !== "object") return req;
  return {
    ...req,
    preferred_time: req.preferred_time ?? req.preferredTime ?? "",
    assigned_to: req.assigned_to ?? req.assignedTo ?? "Not assigned yet",
    status_note: req.status_note ?? req.statusNote ?? "",
    created_at: req.created_at ?? req.createdAt ?? "",
    updated_at: req.updated_at ?? req.updatedAt ?? req.created_at ?? req.createdAt ?? "",
    assigned_person_id: req.assigned_person_id ?? req.assignedPersonId ?? null,
  };
}

export function normalizeMedical(med) {
  if (!med || typeof med !== "object") return med;
  return {
    ...med,
    patient_name: med.patient_name ?? med.patientName ?? "",
    blood_group: med.blood_group ?? med.bloodGroup ?? "",
    primary_doctor: med.primary_doctor ?? med.primaryDoctor ?? "",
    clinic_name: med.clinic_name ?? med.clinicName ?? "",
    doctor_phone: med.doctor_phone ?? med.doctorPhone ?? "",
    recent_visits: Array.isArray(med.recent_visits)
      ? med.recent_visits
      : Array.isArray(med.recentVisits)
      ? med.recentVisits
      : [],
  };
}
