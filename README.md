# The Care Circle

AI-powered family care coordination app helping older adults request help easily, keep medical history and authorised people accessible, and coordinate tasks with family members and caregivers.

## Project Structure

- `frontend/` — React + Vite mobile-first accessible UI (blue & white, senior-friendly bottom navigation, **Get Help**, **My Medical History**, **My Authorised People**).
- `backend/` — FastAPI backend with isolated storage layer (`app/store.py`) ready to connect to **Supabase (Postgres)**, AI request analyzer (`app/ai_service.py` with Gemini/OpenAI support + safe rule-based fallback), and escalation logic (`app/escalation.py`).

## Quick Start

### Backend
```powershell
cd backend
.\venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --port 8000
```
Swagger UI: `http://localhost:8000/docs`

### Frontend
```powershell
cd frontend
npm run dev
```
Web UI: `http://localhost:5173/`

## Next Steps
1. Integrate **Supabase** Postgres in `backend/app/store.py`.
2. Build matching **Family Member** and **Caregiver** dashboards wired to the backend API.
3. Add voice (STT/TTS) and package as an Android APK using **Capacitor**.
