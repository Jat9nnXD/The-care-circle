/* Complete API client for The Care Circle backend (FastAPI) */

const API_BASE = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/+$/, "");
const REQUEST_TIMEOUT_MS = 12000;

async function requestJson(path, options = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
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
      const err = new Error(detail);
      err.status = response.status;
      throw err;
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

export function getApiBaseUrl() {
  return API_BASE;
}

/* ---------- Health & Profiles ---------- */
export function checkHealth() {
  return requestJson("/health");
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
