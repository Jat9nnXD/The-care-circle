# The Care Circle — Minimalist Dashboard Audit Report

**Branch:** `ralph/minimalist-dashboard-rebuild`  
**Date:** 2026-12-19  
**Scope:** End-to-end audit of Frontend (`frontend/`), Backend (`backend/`), live API integration (`http://localhost:8000` + `http://localhost:5173`), Desktop (`1440x900`) and Mobile (`390x844`) responsiveness, accessibility, and code hygiene.

---

## 1. Automated & Static Verification

| Check | Command / Method | Result |
|---|---|---|
| Frontend Lint | `cd frontend && npm run lint` (`oxlint`) | **PASS** — 0 warnings, 0 errors across 16 files |
| Frontend Build | `cd frontend && npm run build` (`vite build`) | **PASS** — 29 modules transformed, built in 257ms |
| Backend Compile | `cd backend && .\venv\Scripts\python.exe -W error -m compileall -q app` | **PASS** — 0 errors / warnings |
| Backend API & Parity Tests | `cd backend && .\venv\Scripts\python.exe tests/test_api.py` | **PASS** — 12/12 tests passed |
| Static Emoji / Dialog / Secret Scan | Node scan across `frontend/src` and `frontend/index.html` | **PASS** — 0 emojis, 0 `window.confirm`/`alert`/`prompt`, 0 hardcoded secrets |
| Static CSS Class Check | Literal `className` cross-check against `frontend/src/index.css` | **PASS** — 0 missing CSS classes |

---

## 2. Live Browser Audit Summary (Desktop `1440x900` & Mobile `390x844`)

Verified end-to-end against the live FastAPI backend (`http://localhost:8000`):

- **Login Page:** 3 role options (Older Adult — Asha Mehta, Family Member — Rohan Mehta, Caregiver — Priya Sharma), keyboard-accessible `radiogroup`, 0 overflow on desktop & mobile.
- **Older Adult Workspace:** Greeting (`getTimeGreeting()`), 4 clickable KPI cards, Daily Check-In (`POST /api/check-ins` -> 201), Get Help 2-step AI Analyze (`POST /api/requests/analyze` -> 200) + clarification + confirmation (`POST /api/requests` -> 201) with honest non-Ola/Uber/Rapido disclaimer, date-scoped daily medicine checklist (`care_circle_taken_meds_YYYY-MM-DD`), Test Pharmacy order creation (`POST /api/pharmacy-orders` -> 201) & order tracking, and Authorised People with `ConfirmModal` delete guard.
- **Family Workspace:** 4 clickable KPI cards pre-filtering Care Requests, inline Caregiver Assignment (`PATCH /api/requests/{id}/assign` -> 200), configurable Escalation Check (`2 min rule` vs `Immediate (Demo)`), live search & 7 `REQUEST_STATUS_META` status filter pills, Test Pharmacy order filtering, and Activity Timeline.
- **Caregiver Workspace:** On-Duty Quick Reference strip (blood group, allergies, 1-tap `tel:` links), 4 clickable KPI cards, Accept (`In Progress`) & Mark Completed with note, collapsible Completed History, Pharmacy Pickups tab, and Alerts tab with `Mark all read`.
- **Cross-Role Completion Sync:** Returning to Older Adult confirmed the completed hospital transport request and caregiver completion note (`"Dropped safely at Alexis Hospital."`) appeared in Request History.
- **Console & Layout:** **0 console errors**, **0 HTTP >= 400 errors**, and **0 horizontal overflow** (`scrollWidth <= innerWidth`) across all tested desktop (`1440x900`) and mobile (`390x844`) views.

---

## 3. Defects Found & Fixed During Audit

1. **False Offline / `Local Demo` Fallback on Slow Mutations (Fixed):**
   - *Cause:* `frontend/src/api.js` used a 5s `REQUEST_TIMEOUT_MS`, and `frontend/src/App.jsx` ran `await syncAll({ quiet: true })` inside the same `try/catch` block as mutations (`handleCreateRequest`, `handleAssignCaregiver`, etc.) without deduplicating concurrent 9-endpoint `syncAll` polls. When a background sync timed out after a mutation succeeded, the UI falsely showed `"Saved locally (backend offline)."` or `"Backend is offline"`.
   - *Fix:* Increased `REQUEST_TIMEOUT_MS` to `12000`, added `syncInFlightRef` deduplication in `syncAll`, applied optimistic state updates on mutation success, and moved `syncAll({ quiet: true })` outside mutation `try/catch` blocks. Re-verified in browser: Check-In, Create Request, and Caregiver Assignment all stayed `"Live API"` with HTTP 200/201.
2. **Mobile Role Switcher Drawer Opening Off-Screen When Scrolled (Fixed):**
   - *Cause:* `.mobile-drawer` in `frontend/src/index.css` was in-flow at the top of `.workspace-main`, so tapping the sticky topbar `Role` button while scrolled down rendered the drawer off-screen, and it stayed open across role switches.
   - *Fix:* Styled `.mobile-drawer` as `position: fixed; top: 68px; left: 12px; right: 12px; z-index: 45;` and derived drawer open state from `${user.id}-${activeTab}` in `AppShell.jsx` so it auto-closes on role/tab change without `setState` in `useEffect`. Re-verified at `390x844` scrolled `-400px`.
3. **Authorised Person Initials Mismatch (Fixed in Code):**
   - *Cause:* `Neha Mehta` had `initials: "NS"` instead of `"NM"` in `backend/app/store.py` and `frontend/src/data/mockData.js`.
   - *Fix:* Updated both files to `"NM"`. *(Note: an already-seeded row in the external Supabase database still retains `"NS"` until updated in Supabase; not overwritten automatically to preserve existing user data.)*

---

## 4. Remaining Scope Notes (Hackathon / Future Roadmap)

The minimalist dashboard rebuild (`US-001`–`US-006`) is complete and verified. If continuing beyond the dashboard rebuild toward full production:
- **Authentication & Multi-Tenant RBAC:** Currently uses a 1-click demo role switcher (`Older Adult`, `Family Member`, `Caregiver`) without password login/registration/JWT routes.
- **SQLite / ORM Persistence:** Backend currently supports in-memory `CareCircleStore` and optional `SupabaseStore` (`backend/app/supabase_store.py`).
- **Capacitor Android Packaging:** Not yet initialized in `frontend/` (`capacitor.config.*` / `android/`).
