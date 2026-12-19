# The Care Circle — Backend API

FastAPI backend built for easy manual testing first, then ready to connect to **Supabase (Postgres)** by replacing only `app/store.py`.

## 1. Run Locally (Windows PowerShell)

Open PowerShell inside `backend/`:

```powershell
.\venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --port 8000
```

## 2. Easy Manual Testing (No Postman Needed!)

Open your browser to:

- **Swagger UI (Click & Test Every Endpoint):** http://localhost:8000/docs
- **Quick Health Check:** http://localhost:8000/health

## 3. Recommended Manual Test Order

1. `GET /health` — confirm `ok: true` and see active `ai_mode`.
2. `GET /api/profiles` — verify Older Adult, Family Member, and Caregiver profiles.
3. `GET /api/medical-history/older_adult` — inspect medical history, allergies, and medicines.
4. `GET /api/authorised-people` — check trusted contacts, then test `POST /api/authorised-people`.
5. `POST /api/requests/analyze` with:
   ```json
   { "text": "I need an auto to go to the hospital." }
   ```
   Verify it flags missing `destination` and `preferred_time` and asks polite questions.
6. `POST /api/requests` with `confirmed_by_user: false` (should reject with `400`), then `true` (creates task with `201`).
7. `PATCH /api/requests/{id}/assign` with `person_id: "p3"` (Priya Sharma).
8. `PATCH /api/requests/{id}/status` with `action: "accept"`, then `action: "complete"`.
9. `GET /api/notifications?role=older_adult` — confirm the older adult received updates!
10. `POST /api/admin/reset-demo-data` — reset everything cleanly anytime.

## 4. Optional AI API Key Setup

Copy `.env.example` to `.env` and add either `GEMINI_API_KEY` or `OPENAI_API_KEY`.
If no key is set, the backend automatically uses the built-in rule-based analyzer so your demo still works offline.
