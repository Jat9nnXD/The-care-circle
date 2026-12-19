# Care Circle

An AI-powered, **voice-first** personal healthcare and caregiving app designed for senior citizens, their families, and caregivers. Built with **React + Vite + Capacitor (Android)**, **FastAPI**, **Supabase Postgres**, **Gemini AI**, and **gTTS**.

## Download Android APK

Get the latest auto-built Android APK directly from GitHub Releases:

**[Download `care-circle-debug.apk` (Latest Release)](https://github.com/Jat9nnXD/The-care-circle/releases/latest)**

## Live Backend API

- **Render Production API**: `https://the-care-circle.onrender.com`
- **Health Check**: `https://the-care-circle.onrender.com/health`

## Key Features

- **Warm Mobile-First UI**: Forest-green (`#064E3B`) and warm ivory (`#F7F5EF`) design with `Playfair Display` headings, `DM Sans` body text, senior-friendly touch targets, slide-out menu & alerts drawers, and a fixed 5-tab bottom bar (`Home` · `Health` · **raised `Voice` button** · `Search` · `Profile`).
- **Google-Voice-Style AI Assistant**: Tap the center **Voice** button from any screen to open the instant-listen overlay. Supports natural **English, Hindi, and Hinglish**, `MediaRecorder` + Gemini audio transcription fallback, and real server-side **gTTS MP3 voice replies** that work reliably inside Android WebViews.
- **Voice-First Automation (Gemini Function Calling)**:
  - Log medicines (*"Maine dawaai le li"* / *"I took my cholesterol tablet"*)
  - Record daily check-ins (*"I am feeling fine"*)
  - Book doctor appointments
  - Create & auto-assign care assistance requests
  - Trigger urgent Emergency SOS alerts
- **Senior ↔ Family/Caregiver Connect Codes**: Every senior citizen has a unique 6-character pairing code (`Copy`, `Share`, `New Code`) so sons, daughters, and caregivers can link directly to their parent's account.
- **Medications, Appointments & Pharmacy**: Daily schedule tracking (`Taken` / `Pending` / `Missed`), missed-dose checks, booking & rescheduling, and Test Pharmacy ordering.
- **Emergency Assistance (SOS)**: Dedicated SOS screen with real backend escalation, 1-tap `112` / `108` calling, primary family/doctor contacts, and clear emergency instructions.
- **Role-Based Auth & Persistence**: User ID + Password sign-in/registration (`Senior Citizen`, `Family Member`, `Caregiver`) backed by Supabase Postgres with row-level security locked to `service_role`.
- **Real-Time Synchronization**: Server-Sent Events (`/api/events/stream`) sync medicines, check-ins, appointments, and emergency alerts instantaneously across all connected devices with live toast banners.

## Project Structure

- `frontend/` — React + Vite + Capacitor Android app (`android/`), `oxlint`, `npm run cap:sync`
- `backend/` — FastAPI server (`app/main.py`, `ai_service.py`, `supabase_store.py`, `automation.py`, `escalation.py`) + production `Dockerfile`
- `supabase/migrations/` — Non-destructive SQL migrations for medications, appointments, OTP auth, and family pairing codes
- `.github/workflows/build-android-apk.yml` — Automated Android APK build & GitHub Release publishing
- `render.yaml` — One-click Render Docker Web Service blueprint

## Local Quick Start

### Backend
```powershell
cd backend
.\venv\Scripts\Activate.ps1
uvicorn app.main:app --reload --port 8000
```

### Frontend
```powershell
cd frontend
npm install
npm run dev
```

### Android APK Sync
```powershell
cd frontend
npm run cap:sync
```

## Required Environment Variables (`backend/.env`)

See `backend/.env.example` for the full list:
- `SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY`
- `GEMINI_API_KEY` & `GEMINI_MODEL` (default: `gemini-3.5-flash-lite`)
- `OLOSTEP_API_KEY` *(optional)*
- `ALLOWED_ORIGINS` *(includes `https://localhost` for Capacitor Android)*

> Never commit `.env` files. All secrets are excluded via `.gitignore`.
