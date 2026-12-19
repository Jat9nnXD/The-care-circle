# The Care Circle — Backend API

FastAPI backend connected to **Supabase (Postgres)** via `app/supabase_store.py` (with automatic in-memory fallback via `app/store.py` when Supabase env vars are not set).

## 1. Run Locally (Windows PowerShell)

Open PowerShell inside `backend/`:

```powershell
.\venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --port 8000
```

## 2. Interactive Docs & Health Check

- **Swagger UI:** http://localhost:8000/docs
- **Health Check:** http://localhost:8000/health (confirms `storage_mode`, `supabase_configured`, `olostep_configured`, and `ai_mode`)

## 3. API Overview

- **Profiles & Medical History:** `GET /api/profiles`, `GET /api/medical-history/{patient_id}`
- **Authorised People:** `GET/POST /api/authorised-people`, `DELETE /api/authorised-people/{person_id}`
- **AI Request Analyzer:** `POST /api/requests/analyze` (Gemini / OpenAI / rule-based fallback)
- **Care Requests & Escalation:**
  - `GET/POST /api/requests`, `GET /api/requests/{request_id}`
  - `PATCH /api/requests/{request_id}/assign`, `PATCH /api/requests/{request_id}/status`
  - `POST /api/requests/{request_id}/escalate`, `POST /api/escalation/check`
- **Daily Check-Ins:** `GET/POST /api/check-ins` (validates `patient_id` exists)
- **Notifications:**
  - `GET /api/notifications?role=&unread_only=`
  - `POST /api/notifications/{notification_id}/read`
  - `POST /api/notifications/read-all?role=` (batch mark-all-read)
- **Test Pharmacies & Orders (Demo):**
  - `GET /api/pharmacies`, `GET/POST /api/pharmacy-orders`
  - `PATCH /api/pharmacy-orders/{order_id}/status` (enforces valid lifecycle transitions)
- **Olostep Web Data (server-side):** `POST /api/olostep/scrapes`, `GET /api/olostep/scrapes/{scrape_id}`, `GET /api/olostep/retrieve`
- **Dev Reset (in-memory only):** `POST /api/admin/reset-demo-data`

## 4. Environment Setup

Copy `.env.example` to `.env` (never commit `.env`):

- `SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY` — enables Supabase Postgres (`app/supabase_store.py`). Both new `sb_secret_...` keys (`apikey` header only) and legacy `service_role` JWTs are supported.
- `GEMINI_API_KEY` or `OPENAI_API_KEY` *(optional)* — otherwise uses the built-in rule-based analyzer.
- `OLOSTEP_API_KEY` *(optional)* — enables server-side Olostep endpoints.

Database schema (including RLS and least-privilege `service_role` grants) lives in `backend/supabase_schema.sql`.

## 5. Run Automated Tests & Checks

```powershell
cd backend
.\venv\Scripts\python.exe -W error -m compileall -q app
.\venv\Scripts\python.exe -m unittest discover -s tests -v
```
Tests run against an isolated in-memory `CareCircleStore` and never mutate live Supabase data.
