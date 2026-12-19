"""Centralized environment configuration loaded safely from .env."""

import os
from pathlib import Path
from dotenv import load_dotenv

# Load backend/.env reliably regardless of current working directory (safe no-op if missing)
load_dotenv(Path(__file__).resolve().parent.parent / ".env")
load_dotenv()


def _parse_origins(raw: str) -> list[str]:
    origins = [item.strip() for item in raw.split(",") if item.strip()]
    return origins or ["http://localhost:5173", "http://127.0.0.1:5173"]


ALLOWED_ORIGINS: list[str] = _parse_origins(
    os.getenv(
        "ALLOWED_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://localhost,https://localhost,capacitor://localhost",
    )
)

APP_ENV: str = os.getenv("APP_ENV", "development").strip().lower()
IS_PRODUCTION: bool = APP_ENV == "production"
ENABLE_DEV_RESET: bool = (
    os.getenv("ENABLE_DEV_RESET", "false" if IS_PRODUCTION else "true").strip().lower()
    in ("1", "true", "yes")
)

AI_PROVIDER: str = os.getenv("AI_PROVIDER", "auto").strip().lower()
GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
OPENAI_API_KEY: str = os.getenv("OPENAI_API_KEY", "").strip()
OPENAI_MODEL: str = os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip()

try:
    ESCALATION_TIMEOUT_MINUTES: int = max(1, int(os.getenv("ESCALATION_TIMEOUT_MINUTES", "2")))
except ValueError:
    ESCALATION_TIMEOUT_MINUTES = 2

SUPABASE_URL: str = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
SUPABASE_SERVICE_ROLE_KEY: str = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
SUPABASE_ENABLED: bool = bool(SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY)

OLOSTEP_API_KEY: str = os.getenv("OLOSTEP_API_KEY", "").strip()
OLOSTEP_BASE_URL: str = os.getenv("OLOSTEP_BASE_URL", "https://api.olostep.com/v1").strip().rstrip("/")
OLOSTEP_ENABLED: bool = bool(OLOSTEP_API_KEY)
