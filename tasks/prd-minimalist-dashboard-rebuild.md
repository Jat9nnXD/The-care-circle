# PRD: Minimalist Dashboard Rebuild & Comprehensive Audit

## 1. Introduction / Overview

The Care Circle currently has a working multi-role frontend (Older Adult, Family Member, Caregiver) connected to a FastAPI backend with Supabase Postgres / in-memory fallback and Test Pharmacy integration. However, a code audit uncovered several structural, UX, and visual gaps:

- Mixed camelCase/snake_case fallback chains (`preferred_time || preferredTime`, `doctor_phone || doctorPhone`) caused by `mockData.js` drifting from the FastAPI schema.
- Static, non-interactive KPI cards with no search, status-filter parity, or unified chronological activity timeline.
- Hardcoded greeting (`"Good afternoon"` regardless of clock time), non-date-scoped daily medicine checklist (`localStorage` never resets across days), instant 1-click deletion of trusted contacts without a confirmation modal, no "Mark all read" action on notifications, and no `lastSyncedAt` timestamp.
- Background polling runs every 8 seconds even when the browser tab is hidden.
- Escalation check button on Family Overview hardcodes `timeout_minutes=0`, escalating even brand-new pending requests without warning.
- Several backend actions throw raw network errors in offline mode rather than showing calm, honest feedback.

This PRD specifies a **clean from-scratch rebuild** of all three role dashboards, the shared shell, and an ultra-clean **neutral editorial minimalist** design system — followed by a **comprehensive live & technical audit**.

## 2. Goals

- Deliver a cohesive, ultra-clean neutral editorial minimalist UI across Login, Older Adult, Family, and Caregiver workspaces (`#fafaf9` warm off-white canvas, `#ffffff` surfaces, crisp `1px` `#e6e5e0` hairline borders, `#1c1f23` charcoal ink, single `#334e62` muted slate accent, quiet semantic tones only for safety/status).
- Make every dashboard genuinely useful day-to-day: actionable KPI cards (click to filter or jump), live search + status filters, unified chronological Activity Timeline, mark-all-read notifications, date-scoped medicine checklist, and safe delete confirmation modal.
- Eliminate camelCase/snake_case drift between `mockData.js`, API responses, and UI components.
- Ensure honest Demo/Offline behavior: display last-synced timestamp, pause polling when tab is hidden, preserve HTTP 4xx/5xx error messages, and keep Test Pharmacy & non-ride-booking disclaimers clearly visible.
- Complete a comprehensive audit covering live browser E2E (all 3 roles), desktop & mobile responsiveness, contrast/accessibility, API/offline parity, and lint/build/compileall checks — fixing every issue found.

## 3. User Stories

### US-001: Build minimalist editorial design system and data utilities
**Description:** As a developer, I want an ultra-clean neutral editorial CSS design system, crisp SVG icons, and normalized snake_case data/format utilities so all rebuilt dashboards share consistent aesthetics and clean data contracts.

**Acceptance Criteria:**
- [ ] `frontend/index.html` updated with matching `theme-color` (`#334e62`) and clean metadata.
- [ ] `frontend/src/index.css` rebuilt with neutral editorial tokens (`#fafaf9` canvas, `#ffffff` surface, `#e6e5e0` hairline borders, `#1c1f23` ink, `#334e62` slate accent, muted semantic status tokens, generous whitespace, tabular numerals, WCAG AA contrast, `:focus-visible` rings, `prefers-reduced-motion` support, responsive desktop/mobile layout).
- [ ] Existing Test Pharmacy classes used by `PharmacyOrderPanel.jsx` and `PharmacyOrderList.jsx` remain cleanly styled under the new palette.
- [ ] `frontend/src/utils/format.js` provides `REQUEST_STATUS_META`, `ORDER_STATUS_META`, `getTimeGreeting()`, `formatTimeShort()`, `formatRelativeTime()`, `getTodayKey()`, and `normalizeRequest`/`normalizeMedical`.
- [ ] `frontend/src/data/mockData.js` uses consistent snake_case fields matching the FastAPI Pydantic schema.
- [ ] `frontend/src/components/Icons.jsx` adds any needed uniform stroke SVG icons (search, timeline, check-all, chevron, logout, etc.) with zero emojis anywhere.
- [ ] Typecheck passes (`npm run lint` and `npm run build`).

### US-002: Rebuild AppShell, LoginPage, and shared minimalist components
**Description:** As any user (Older Adult, Family, or Caregiver), I want a calm, consistent editorial shell, accessible workspace switcher, actionable KPI cards, unified Activity Timeline, safe confirmation modal, and clean notification/medical/people components.

**Acceptance Criteria:**
- [ ] `frontend/src/pages/LoginPage.jsx` rebuilt with neutral editorial two-column picker (responsive single column on mobile), proper `radiogroup`/`radio` semantics, and honest demo switcher note.
- [ ] `frontend/src/components/AppShell.jsx` rebuilt with slim desktop sidebar, 1-click role switcher, Sign Out button, topbar displaying page title + Live API / Local Demo status pill + `lastSyncedAt` timestamp + Refresh button, mobile bottom nav (max 5 tabs), and mobile role switcher drawer.
- [ ] `frontend/src/components/shared.jsx` exports:
  - `KpiCard` (interactive button when `onClick` is supplied, `aria-pressed` active state, tabular value)
  - `ActivityTimeline` (merges requests, check-ins, pharmacy orders, and alerts sorted newest first, capped cleanly)
  - `ConfirmModal` (accessible dialog with `role="dialog"`, `aria-modal="true"`, Escape-to-close, backdrop close, Confirm/Cancel buttons)
  - `NotificationsPanel` (supports `onMarkAllRead` button when unread > 0, individual Read button, relative timestamp)
  - `MedicalSummaryCards` (normalized fields, allergies alert, clickable doctor `tel:` link)
  - `AuthorisedPeopleSection` (search filter, Add Person collapsible form, `ConfirmModal` guard before delete)
- [ ] Typecheck passes (`npm run lint` and `npm run build`).
- [ ] Verify in browser.

### US-003: Rebuild Older Adult Dashboard from scratch
**Description:** As an older adult (Asha Mehta), I want a calm, uncluttered dashboard with a time-aware greeting, clickable summary KPIs, easy Ask for Help (voice + AI clarification + confirmation), date-scoped medicine checklist, Test Pharmacy access, and a single timeline of updates.

**Acceptance Criteria:**
- [ ] `frontend/src/components/OlderAdultView.jsx` rebuilt cleanly from scratch using `KpiCard`, `ActivityTimeline`, `NotificationsPanel`, `MedicalSummaryCards`, and `AuthorisedPeopleSection`.
- [ ] Greeting uses `getTimeGreeting()` (morning / afternoon / evening based on local clock).
- [ ] 4 clickable KPI cards jump straight to Get Help, Daily Check-In, Daily Medicines, or Authorised People.
- [ ] Home view shows Quick Ask for Help card, Daily Check-In (`I am fine` / `Check on me` with honest status feedback), and unified Activity Timeline.
- [ ] Get Help tab includes 2-step AI Analyze + Voice + Clarification + Confirmation flow (with honest non-Ola/Uber disclaimer) plus searchable/filterable Request History.
- [ ] Medical & Pharmacy tab scopes daily medicine checkboxes by `getTodayKey()` (`care_circle_taken_meds_YYYY-MM-DD`) so progress resets cleanly each day, keeps `Order from Test Pharmacy`, `PharmacyOrderPanel`, and `PharmacyOrderList` working end-to-end.
- [ ] Authorised People tab uses `ConfirmModal` before removing a trusted contact.
- [ ] Typecheck passes (`npm run lint` and `npm run build`).
- [ ] Verify in browser.

### US-004: Rebuild Family Coordination Dashboard from scratch
**Description:** As a family member (Rohan Mehta), I want an actionable coordination dashboard where KPI cards filter requests, I can search and filter requests/check-ins, assign caregivers, run escalation checks with clear timeout choices, track Test Pharmacy orders, and see one chronological activity timeline.

**Acceptance Criteria:**
- [ ] `frontend/src/components/FamilyView.jsx` rebuilt cleanly from scratch using `KpiCard`, `ActivityTimeline`, `NotificationsPanel`, `MedicalSummaryCards`, and `AuthorisedPeopleSection`.
- [ ] Overview tab has 4 clickable KPI cards jumping to pre-filtered `Care Requests` (`pending`, `escalated`, `active`) or `Alerts & Check-Ins`.
- [ ] Action Queue allows inline Caregiver Assignment and Escalate with clear success/error feedback banners.
- [ ] Escalation Check control lets the user choose between `2 min rule` (default) and `Immediate (Demo)` rather than silently forcing `0`.
- [ ] Care Requests tab has a live search input (title, destination, category, caregiver) + status filter pills using `REQUEST_STATUS_META` labels with live counts + empty-state reset button.
- [ ] Alerts & Check-Ins tab has `Mark all read` on notifications and searchable Check-In history.
- [ ] Medical & Pharmacy tab shows `MedicalSummaryCards` and filterable `PharmacyOrderList` (`All`, `Active`, `Delivered`).
- [ ] Authorised People tab uses `ConfirmModal` before deleting a trusted person.
- [ ] Typecheck passes (`npm run lint` and `npm run build`).
- [ ] Verify in browser.

### US-005: Rebuild Caregiver Task Board and wire App.jsx sync & offline parity
**Description:** As a caregiver (Priya Sharma), I want a focused minimalist task board with quick emergency info, searchable/filterable tasks, clear accept/decline/complete actions, and pharmacy pickup tracking — backed by smart polling, `lastSyncedAt`, mark-all-read, and graceful offline handling across the whole app.

**Acceptance Criteria:**
- [ ] `frontend/src/components/CaregiverView.jsx` rebuilt cleanly from scratch with On-Duty Quick Reference strip, 4 actionable KPI cards, live search + urgency/status filter pills, Accept / Decline (inline reason) / Mark Completed (optional note), collapsible Completed History, filterable Pharmacy Pickups tab, and Alerts tab with `Mark all read`.
- [ ] `frontend/src/App.jsx` tracks `lastSyncedAt`, pauses polling when `document.hidden` is true (resumes immediately on `visibilitychange`), implements `handleMarkAllNotificationsRead(role)`, normalizes incoming API/mock records, handles offline errors honestly across all handlers (preserving real HTTP 4xx/5xx messages), and resets no unintended global state on tab switches.
- [ ] `PharmacyOrderPanel.jsx` and `PharmacyOrderList.jsx` verified to render cleanly with the new neutral editorial tokens and zero emojis.
- [ ] Typecheck passes (`npm run lint` and `npm run build`).
- [ ] Verify in browser.

### US-006: Comprehensive dashboard audit & polish fixes
**Description:** As a product owner and hackathon judge, I want a thorough end-to-end audit of functionality, visual polish, desktop/mobile responsiveness, accessibility/contrast, API/offline parity, and code quality — with every discovered issue fixed and documented.

**Acceptance Criteria:**
- [ ] Automated checks pass: `npm run lint` (0 errors, 0 warnings), `npm run build`, backend `.\venv\Scripts\python.exe -W error -m compileall -q app`, and FastAPI `TestClient` smoke tests covering all core endpoints.
- [ ] Static audit confirms zero emojis in UI source, zero `window.confirm`/`window.alert`, zero leftover broken CSS classes, clean snake_case usage, and zero hardcoded secrets.
- [ ] Live browser audit via `browser` subagent against running `http://localhost:5173` and `http://localhost:8000` covers Login, Older Adult (4 tabs + medicine check + AI request + Test Pharmacy order & status simulation), Family (5 tabs + KPI click-to-filter + search/filters + assign/escalate + mark-all-read + Add/Cancel Delete person), and Caregiver (3 tabs + search/filter + accept/complete + pharmacy pickup).
- [ ] Both Desktop (`~1440px`) and Mobile (`~390px`) viewports verified free of horizontal overflow, clipping, overlapping controls, or console/network errors.
- [ ] Any defects found during audit are fixed and re-verified.
- [ ] Audit report saved to `tasks/audit-minimalist-dashboard.md` with concrete checks, fixes, and final status.

## 4. Functional Requirements

- FR-1: All 3 roles share a unified neutral editorial design system with zero emojis and WCAG AA contrast.
- FR-2: Clicking any KPI card navigates to or filters the corresponding section.
- FR-3: Request lists and people directories support instant client-side search and status filtering with empty-state reset actions.
- FR-4: Each dashboard overview renders a chronological Activity Timeline uniting requests, check-ins, pharmacy orders, and alerts.
- FR-5: Daily medicine checklist state persists per calendar day (`YYYY-MM-DD`).
- FR-6: Deleting an authorised person requires confirmation in an accessible modal dialog.
- FR-7: Notifications support marking individual items read or marking all unread items read in one action.
- FR-8: Topbar shows live API/offline state and last-synced time; polling pauses while the tab is hidden.
- FR-9: Simulated integrations (Test Pharmacy, non-ride-booking coordination) remain explicitly labeled as Test/Demo.

## 5. Non-Goals (Out of Scope)

- No real authentication, OAuth, or password system (demo role switcher stays intentionally transparent).
- No real Ola/Uber/Rapido booking or real pharmacy fulfillment.
- No database schema changes or migrations (existing Supabase + in-memory API contracts stay stable).
- No new npm runtime dependencies (stay lightweight: React 19 + Vite 8 + `oxlint` + pure CSS + inline stroke SVGs).

## 6. Design Considerations

- **Palette:** `#fafaf9` canvas, `#ffffff` card surface, `#f4f4f1` subtle tint, `#e6e5e0` hairline border, `#1c1f23` primary ink, `#4f5760` secondary ink, `#636b75` muted ink (contrast checked against `#ffffff`/`#fafaf9`), `#334e62` single muted slate accent.
- **Typography:** Clean sans-serif system stack (`-apple-system, BlinkMacSystemFont, "Segoe UI", "Inter", system-ui, sans-serif`), tight letter-spacing on headings, `tabular-nums` on KPIs, counts, phones, and timestamps.
- **Spacing & Geometry:** Generous breathing room (`20px–28px` section gaps), restrained border radius (`8px–12px`), `1px` crisp borders instead of heavy drop shadows, `44px+` minimum tap targets on primary/senior controls.

## 7. Technical Considerations

- Reuse existing `frontend/src/api.js` contract (`VITE_API_URL`, default `http://localhost:8000`).
- Preserve `demo-order-*` offline simulation handling and real HTTP error preservation (`if (error?.status) throw error`).
- Keep `backend/app/main.py` untouched unless the US-006 audit uncovers a real defect.

## 8. Success Metrics

- 0 lint errors/warnings, clean Vite build, clean backend `compileall`, passing `TestClient` suite.
- 0 browser console errors, 0 horizontal overflow on `390px` mobile and `1440px` desktop.
- Complete live end-to-end verification across all 3 role workflows and Test Pharmacy order simulation.

## 9. Open Questions

None — all requirements confirmed by user.
