/* Complete API client for The Care Circle backend (FastAPI) */

const DEFAULT_API_BASE = import.meta.env.DEV
  ? "http://localhost:8000"
  : "https://the-care-circle.onrender.com";
const RAW_API_BASE = (import.meta.env.VITE_API_URL || "").trim().replace(/\/+$/, "");
const API_BASE =
  RAW_API_BASE && /^https?:\/\/[^/]+$/i.test(RAW_API_BASE)
    ? RAW_API_BASE
    : DEFAULT_API_BASE;
const REQUEST_TIMEOUT_MS = 30000;
let authToken = null;
let onUnauthorizedHandler = null;

export function setAuthToken(token) {
  authToken = token || null;
}

export function setOnUnauthorized(handler) {
  onUnauthorizedHandler = typeof handler === "function" ? handler : null;
}

async function requestJson(path, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      let detail = `Request failed (${response.status})`;
      try {
        const body = await response.json();
        if (body?.detail) {
          detail = typeof body.detail === "string" ? body.detail : detail;
        }
      } catch {
        // Leave fallback message when body is not JSON.
      }
      if (
        response.status === 401 &&
        authToken &&
        !path.startsWith("/api/auth/login") &&
        !path.startsWith("/api/auth/register")
      ) {
        onUnauthorizedHandler?.(detail);
      }
      const err = new Error(detail);
      err.status = response.status;
      throw err;
    }

    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    if (!contentType.includes("application/json")) {
      throw new Error(
        API_BASE
          ? `Server returned an unexpected response (${response.status}). Check your Render backend URL.`
          : "Backend URL (VITE_API_URL) is not configured in this APK build yet."
      );
    }

    return await response.json();
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("Backend request timed out.");
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

export function getAuthToken() {
  return authToken;
}

export function getEventsStreamUrl() {
  if (!authToken) return null;
  return `${API_BASE}/api/events/stream?token=${encodeURIComponent(authToken)}`;
}

export function getApiBaseUrl() {
  return API_BASE;
}

/* ---------- User ID + Password Auth ---------- */
export function loginUser(payload) {
  return requestJson("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function registerUser(payload) {
  return requestJson("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchCurrentUser() {
  return requestJson("/api/auth/me");
}

export function logoutUser() {
  return requestJson("/api/auth/logout", { method: "POST" });
}

/* ---------- Health & Profiles ---------- */
export function checkHealth() {
  return requestJson("/health");
}

export function fetchBootstrap(patientId = "older_adult") {
  const qs = patientId ? `?patient_id=${encodeURIComponent(patientId)}` : "";
  return requestJson(`/api/bootstrap${qs}`);
}

export function fetchProfiles() {
  return requestJson("/api/profiles");
}

export function fetchMedicalHistory(patientId = "older_adult") {
  return requestJson(`/api/medical-history/${encodeURIComponent(patientId)}`);
}

/* ---------- Authorised People ---------- */
export function fetchAuthorisedPeople() {
  return requestJson("/api/authorised-people");
}

export function addAuthorisedPerson(payload) {
  return requestJson("/api/authorised-people", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteAuthorisedPerson(personId) {
  return requestJson(`/api/authorised-people/${encodeURIComponent(personId)}`, {
    method: "DELETE",
  });
}

/* ---------- AI Analyzer & Care Requests ---------- */
export function analyzeCareRequest(payload) {
  return requestJson("/api/requests/analyze", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchRequests() {
  return requestJson("/api/requests");
}

export function createCareRequest(payload) {
  return requestJson("/api/requests", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function assignCaregiver(requestId, payload) {
  return requestJson(`/api/requests/${encodeURIComponent(requestId)}/assign`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function updateCareRequestStatus(requestId, payload) {
  return requestJson(`/api/requests/${encodeURIComponent(requestId)}/status`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function escalateCareRequest(requestId, payload) {
  return requestJson(`/api/requests/${encodeURIComponent(requestId)}/escalate`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function runEscalationCheck(timeoutMinutes = 0) {
  return requestJson(`/api/escalation/check?timeout_minutes=${encodeURIComponent(timeoutMinutes)}`, {
    method: "POST",
  });
}

/* ---------- Check-Ins ---------- */
export function fetchCheckIns() {
  return requestJson("/api/check-ins");
}

export function createCheckIn(payload) {
  return requestJson("/api/check-ins", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

/* ---------- Notifications ---------- */
export function fetchNotifications(role) {
  const qs = role ? `?role=${encodeURIComponent(role)}` : "";
  return requestJson(`/api/notifications${qs}`);
}

export function markNotificationRead(notificationId) {
  return requestJson(`/api/notifications/${encodeURIComponent(notificationId)}/read`, {
    method: "POST",
  });
}

export function markAllNotificationsRead(role) {
  const qs = role ? `?role=${encodeURIComponent(role)}` : "";
  return requestJson(`/api/notifications/read-all${qs}`, {
    method: "POST",
  });
}

/* ---------- Test Pharmacies ---------- */
export function fetchPharmacies() {
  return requestJson("/api/pharmacies");
}

export function fetchPharmacyOrders() {
  return requestJson("/api/pharmacy-orders");
}

export function createPharmacyOrder(payload) {
  return requestJson("/api/pharmacy-orders", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updatePharmacyOrderStatus(orderId, payload) {
  return requestJson(`/api/pharmacy-orders/${encodeURIComponent(orderId)}/status`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

/* ---------- Medications & Logs ---------- */
export function fetchMedications(patientId = "older_adult") {
  return requestJson(`/api/medications?patient_id=${encodeURIComponent(patientId)}`);
}

export function createMedication(payload) {
  return requestJson("/api/medications", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateMedication(medId, payload) {
  return requestJson(`/api/medications/${encodeURIComponent(medId)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteMedication(medId) {
  return requestJson(`/api/medications/${encodeURIComponent(medId)}`, {
    method: "DELETE",
  });
}

export function logMedication(medId, payload) {
  return requestJson(`/api/medications/${encodeURIComponent(medId)}/log`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchMedicationLogs(patientId = "older_adult") {
  return requestJson(`/api/medication-logs?patient_id=${encodeURIComponent(patientId)}`);
}

export function checkMissedMedications(patientId = "older_adult") {
  return requestJson(`/api/medications/check-missed?patient_id=${encodeURIComponent(patientId)}`, {
    method: "POST",
  });
}

/* ---------- Appointments ---------- */
export function fetchAppointments(patientId = "older_adult") {
  return requestJson(`/api/appointments?patient_id=${encodeURIComponent(patientId)}`);
}

export function createAppointment(payload) {
  return requestJson("/api/appointments", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateAppointment(appointmentId, payload) {
  return requestJson(`/api/appointments/${encodeURIComponent(appointmentId)}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteAppointment(appointmentId) {
  return requestJson(`/api/appointments/${encodeURIComponent(appointmentId)}`, {
    method: "DELETE",
  });
}

export function checkAppointmentReminders(patientId = "older_adult") {
  return requestJson(`/api/appointments/check-reminders?patient_id=${encodeURIComponent(patientId)}`, {
    method: "POST",
  });
}

/* ---------- Conversational AI Care Assistant ---------- */
export function sendAssistantChat(payload) {
  return requestJson("/api/assistant/chat", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function sendAssistantVoice(payload) {
  return requestJson("/api/assistant/voice", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function fetchAssistantSpeechBlob(text, language = "en-IN") {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_BASE}/api/assistant/speak`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: JSON.stringify({ text, language }),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`TTS failed (${response.status})`);
    }
    return await response.blob();
  } finally {
    clearTimeout(timeoutId);
  }
}

/* ---------- Autonomous AI Coordination & SOS ---------- */
export function runAutomationChecks(patientId = "older_adult") {
  return requestJson(`/api/automation/run-checks?patient_id=${encodeURIComponent(patientId)}`, {
    method: "POST",
  });
}

export function triggerEmergencySos(patientId = "older_adult", reason = "1-Tap Emergency SOS pressed by senior citizen.") {
  return requestJson(
    `/api/emergency/sos?patient_id=${encodeURIComponent(patientId)}&reason=${encodeURIComponent(reason)}`,
    { method: "POST" }
  );
}

/* ---------- Family Pairing Codes (Senior <-> Family/Caregiver) ---------- */
export function fetchFamilyLinks() {
  return requestJson("/api/family-link/members");
}

export function regenerateFamilyCode() {
  return requestJson("/api/family-link/code/regenerate", { method: "POST" });
}

export function connectWithFamilyCode(code) {
  return requestJson("/api/family-link/connect", {
    method: "POST",
    body: JSON.stringify({ code }),
  });
}
