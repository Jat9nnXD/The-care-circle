/* API client for The Care Circle backend (FastAPI) with short timeouts
   so the UI can fall back cleanly to local demo state when offline. */

const API_BASE = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/+$/, "");
const REQUEST_TIMEOUT_MS = 4000;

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
        // Leave fallback message when response body is not JSON.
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
