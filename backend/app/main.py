r"""
The Care Circle — FastAPI Backend Entry Point

Run locally from the backend/ folder:
    .\venv\Scripts\Activate.ps1
    uvicorn app.main:app --reload --port 8000

Interactive API test page (Swagger UI):
    http://localhost:8000/docs
"""

from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
import asyncio
import hashlib
import hmac
import io
import re
import time
import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse, Response, StreamingResponse

from . import config, olostep_service
from .events import broadcaster
from .ai_service import analyze_request, chat_with_assistant, transcribe_audio_with_gemini
from .automation import create_and_assign_care_task, run_autonomous_coordination
from .escalation import escalate_single_request, run_auto_escalation_check
from .models import (
    AnalyzeRequestInput,
    AnalyzeRequestResult,
    Appointment,
    AppointmentCreate,
    AppointmentUpdate,
    AssignCaregiverInput,
    AssistantChatInput,
    AssistantChatResult,
    AssistantSpeakInput,
    AssistantVoiceInput,
    AuthorisedPerson,
    AuthorisedPersonCreate,
    AuthSessionResult,
    CareRequest,
    CareRequestCreate,
    CheckIn,
    CheckInCreate,
    EscalateInput,
    FamilyCodeResult,
    FamilyConnectInput,
    FamilyLinkMember,
    FamilyLinksResult,
    LoginInput,
    MarkAllReadResult,
    MedicalHistory,
    Medication,
    MedicationCreate,
    MedicationLog,
    MedicationLogCreate,
    MedicationUpdate,
    MedicationWithStatus,
    NotificationItem,
    OlostepRetrieveFormat,
    OlostepScrapeRequest,
    Pharmacy,
    PharmacyOrder,
    PharmacyOrderCreate,
    PharmacyOrderStatusUpdate,
    Profile,
    RegisterInput,
    UpdateStatusInput,
    UserRole,
)
from .store import store, utc_now_iso

app = FastAPI(
    title="The Care Circle API",
    description=(
        "Backend API for AI-powered family care coordination. "
        "Uses Supabase Postgres when configured in .env, or in-memory fallback for local tests."
    ),
    version="1.0.0",
    docs_url=None if config.IS_PRODUCTION else "/docs",
    redoc_url=None if config.IS_PRODUCTION else "/redoc",
    openapi_url=None if config.IS_PRODUCTION else "/openapi.json",
)

app.add_middleware(GZipMiddleware, minimum_size=500)
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Authorization"],
)

_RATE_LIMIT_WINDOW_SEC = 60.0
_RATE_LIMIT_MAX_REQUESTS = 40
_rate_buckets: dict[str, list[float]] = defaultdict(list)


def _check_rate_limit(request: Request) -> None:
    client_ip = request.client.host if request.client else "unknown"
    now = time.monotonic()
    if len(_rate_buckets) > 500:
        stale_ips = [ip for ip, ts_list in _rate_buckets.items() if not ts_list or now - ts_list[-1] >= _RATE_LIMIT_WINDOW_SEC]
        for ip in stale_ips:
            _rate_buckets.pop(ip, None)
    recent = [ts for ts in _rate_buckets[client_ip] if now - ts < _RATE_LIMIT_WINDOW_SEC]
    if len(recent) >= _RATE_LIMIT_MAX_REQUESTS:
        _rate_buckets[client_ip] = recent
        raise HTTPException(
            status_code=429,
            detail="Too many requests. Please wait a moment and try again.",
        )
    recent.append(now)
    _rate_buckets[client_ip] = recent


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), geolocation=(), microphone=(self)"
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(httpx.HTTPStatusError)
async def handle_upstream_http_error(_request, exc: httpx.HTTPStatusError) -> JSONResponse:
    return JSONResponse(
        status_code=502,
        content={
            "detail": (
                f"Database service returned HTTP {exc.response.status_code}. "
                "Check SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in backend/.env."
            )
        },
    )


@app.exception_handler(httpx.RequestError)
async def handle_upstream_network_error(_request, exc: httpx.RequestError) -> JSONResponse:
    return JSONResponse(
        status_code=503,
        content={"detail": f"Could not reach database service ({type(exc).__name__})."},
    )


# -------------------- Health & Meta --------------------
@app.get("/", tags=["Health"])
def root() -> dict[str, str]:
    return {
        "service": "The Care Circle API",
        "status": "running",
        "storage": store.storage_mode,
        "docs": "/docs",
    }


@app.get("/health", tags=["Health"])
def health_check() -> dict[str, object]:
    ai_mode = (
        "gemini"
        if config.AI_PROVIDER in ("auto", "gemini") and config.GEMINI_API_KEY
        else "openai"
        if config.AI_PROVIDER in ("auto", "openai") and config.OPENAI_API_KEY
        else "fallback_rule_parser"
    )
    return {
        "ok": True,
        "storage_mode": store.storage_mode,
        "supabase_configured": config.SUPABASE_ENABLED,
        "olostep_configured": config.OLOSTEP_ENABLED,
        "ai_mode": ai_mode,
        "escalation_timeout_minutes": config.ESCALATION_TIMEOUT_MINUTES,
        "request_count": len(store.list_requests()),
        "pending_migrations": sorted(getattr(store, "pending_migrations", set())),
    }


# -------------------- User ID + Password Authentication --------------------
_PASSWORD_SALT = "care-circle-local-auth-v1"


def _hash_password(raw_password: str) -> str:
    return hashlib.sha256(f"{_PASSWORD_SALT}:{raw_password}".encode("utf-8")).hexdigest()


# Default hashed credentials mapped to seeded profile IDs (never exposed to clients)
_DEFAULT_CREDENTIALS: dict[str, dict[str, str]] = {
    "asha1": {"user_id": "older_adult", "password_hash": _hash_password("asha1234")},
    "care1": {"user_id": "caregiver", "password_hash": _hash_password("care1234")},
    "member1": {"user_id": "family", "password_hash": _hash_password("mem1234")},
}

# Dynamically registered accounts created via /api/auth/register
_CUSTOM_CREDENTIALS: dict[str, dict[str, str]] = {}


@app.post("/api/auth/login", response_model=AuthSessionResult, tags=["Auth"])
def login_with_password(payload: LoginInput, request: Request) -> AuthSessionResult:
    _check_rate_limit(request)
    username = payload.username.strip().lower()
    record = _DEFAULT_CREDENTIALS.get(username) or _CUSTOM_CREDENTIALS.get(username)
    if not record or not hmac.compare_digest(
        record["password_hash"], _hash_password(payload.password)
    ):
        raise HTTPException(status_code=401, detail="Invalid User ID or password.")

    user = store.get_profile(record["user_id"])
    if not user:
        raise HTTPException(status_code=404, detail="Account profile not found.")

    token = store.create_session(user.id)
    return AuthSessionResult(token=token, user=user, is_new_user=False)


@app.post("/api/auth/register", response_model=AuthSessionResult, status_code=201, tags=["Auth"])
def register_with_password(payload: RegisterInput, request: Request) -> AuthSessionResult:
    _check_rate_limit(request)
    username = payload.username.strip().lower()
    if username in _DEFAULT_CREDENTIALS or username in _CUSTOM_CREDENTIALS:
        raise HTTPException(status_code=409, detail="This User ID is already taken. Please choose another.")

    phone_hash = int(hashlib.sha256(username.encode("utf-8")).hexdigest()[:8], 16)
    phone_value = payload.phone.strip() or f"999{phone_hash % 10000000:07d}"
    try:
        user = store.register_profile(
            phone=phone_value,
            name=payload.name.strip(),
            role=payload.role,
            age=payload.age,
            blood_group=payload.blood_group,
        )
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    _CUSTOM_CREDENTIALS[username] = {
        "user_id": user.id,
        "password_hash": _hash_password(payload.password),
    }
    token = store.create_session(user.id)
    return AuthSessionResult(token=token, user=user, is_new_user=True)


@app.get("/api/auth/me", response_model=Profile, tags=["Auth"])
def get_current_user(authorization: str | None = Header(default=None)) -> Profile:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing session token.")
    token = authorization.split(" ", 1)[1].strip()
    user = store.get_session_user(token)
    if not user:
        raise HTTPException(status_code=401, detail="Session expired or invalid.")
    return user


def require_auth(authorization: str | None = Header(default=None)) -> Profile:
    return get_current_user(authorization=authorization)


def _ensure_patient_access(current_user: Profile, patient_id: str) -> None:
    if current_user.role == "older_adult" and current_user.id != patient_id:
        raise HTTPException(
            status_code=403,
            detail="You can only access your own medical and care records.",
        )


def _require_role(current_user: Profile, allowed_roles: tuple[str, ...]) -> None:
    if current_user.role not in allowed_roles:
        raise HTTPException(
            status_code=403,
            detail="Your role does not have permission for this action.",
        )


@app.post("/api/auth/logout", tags=["Auth"])
def logout_user(authorization: str | None = Header(default=None)) -> dict[str, bool]:
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        store.delete_session(token)
    return {"ok": True}


# -------------------- Real-Time Synchronization Stream (SSE) --------------------
@app.get("/api/events/stream", tags=["Real-Time Sync"])
async def stream_care_events(
    request: Request,
    token: str = Query(..., min_length=8),
) -> StreamingResponse:
    """
    Server-Sent Events stream keeping senior, family, and caregiver phones synced
    in real time whenever medicines, check-ins, appointments, requests, or SOS change.
    """
    user = store.get_session_user(token.strip())
    if not user:
        raise HTTPException(status_code=401, detail="Invalid or expired session token.")

    async def event_generator():
        entry = broadcaster.subscribe()
        _loop, queue = entry
        yield f"event: connected\ndata: {{\"user_id\":\"{user.id}\",\"role\":\"{user.role}\"}}\n\n"
        try:
            while True:
                if await request.is_disconnected():
                    break
                try:
                    msg = await asyncio.wait_for(queue.get(), timeout=20.0)
                    yield msg
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
        finally:
            broadcaster.unsubscribe(entry)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# -------------------- Fast Bootstrap (Single-Request Dashboard Sync) --------------------
_bootstrap_executor = ThreadPoolExecutor(max_workers=8, thread_name_prefix="bootstrap")


@app.get("/api/bootstrap", tags=["Health"])
def get_bootstrap_data(
    patient_id: str | None = Query(default=None),
    current_user: Profile = Depends(require_auth),
) -> dict[str, object]:
    """
    Return all dashboard state in a single compressed response instead of 14
    separate browser HTTP requests. Reads execute in parallel server-side over
    pooled keep-alive connections.
    """
    target_patient_id = (
        patient_id or ("older_adult" if current_user.role != "older_adult" else current_user.id)
    ).strip()
    _ensure_patient_access(current_user, target_patient_id)

    def _safe_profiles() -> list[Profile]:
        try:
            return store.list_profiles()
        except Exception:
            return []

    def _safe_family_links() -> FamilyLinksResult | None:
        try:
            return store.get_family_links(current_user)
        except Exception:
            return None

    futures = {
        "profiles": _bootstrap_executor.submit(_safe_profiles),
        "medical": _bootstrap_executor.submit(store.get_medical_history, target_patient_id),
        "requests": _bootstrap_executor.submit(store.list_requests),
        "authorised_people": _bootstrap_executor.submit(store.list_authorised_people),
        "check_ins": _bootstrap_executor.submit(store.list_check_ins),
        "pharmacies": _bootstrap_executor.submit(store.list_pharmacies),
        "pharmacy_orders": _bootstrap_executor.submit(store.list_pharmacy_orders),
        "medications": _bootstrap_executor.submit(store.list_medications, target_patient_id),
        "medication_logs": _bootstrap_executor.submit(store.list_medication_logs, target_patient_id),
        "appointments": _bootstrap_executor.submit(store.list_appointments, target_patient_id),
        "notifications": _bootstrap_executor.submit(store.list_notifications),
        "family_links": _bootstrap_executor.submit(_safe_family_links),
    }

    all_notifications = futures["notifications"].result()
    notifications_by_role: dict[str, list[NotificationItem]] = {
        "older_adult": [],
        "family": [],
        "caregiver": [],
    }
    for item in all_notifications:
        bucket = notifications_by_role.get(item.target_role)
        if bucket is not None:
            bucket.append(item)

    return {
        "patient_id": target_patient_id,
        "profiles": futures["profiles"].result(),
        "medical": futures["medical"].result(),
        "requests": futures["requests"].result(),
        "authorised_people": futures["authorised_people"].result(),
        "check_ins": futures["check_ins"].result(),
        "pharmacies": futures["pharmacies"].result(),
        "pharmacy_orders": futures["pharmacy_orders"].result(),
        "medications": futures["medications"].result(),
        "medication_logs": futures["medication_logs"].result(),
        "appointments": futures["appointments"].result(),
        "notifications_by_role": notifications_by_role,
        "family_links": futures["family_links"].result(),
    }


# -------------------- Profiles --------------------
@app.get("/api/profiles", response_model=list[Profile], tags=["Profiles"])
def list_profiles(_current_user: Profile = Depends(require_auth)) -> list[Profile]:
    """Return user role profiles (authentication required)."""
    return store.list_profiles()


# -------------------- Parent-to-Child / Caregiver Pairing Codes --------------------
@app.get("/api/family-link/code", response_model=FamilyCodeResult, tags=["Family Pairing"])
def get_family_connect_code(
    current_user: Profile = Depends(require_auth),
) -> FamilyCodeResult:
    """Senior citizens get (or auto-generate) their unique 6-character connect code."""
    _require_role(current_user, ("older_adult",))
    return store.get_or_create_family_code(current_user.id)


@app.post(
    "/api/family-link/code/regenerate",
    response_model=FamilyCodeResult,
    tags=["Family Pairing"],
)
def regenerate_family_connect_code(
    current_user: Profile = Depends(require_auth),
) -> FamilyCodeResult:
    """Generate a new unique 6-character connect code for the senior citizen."""
    _require_role(current_user, ("older_adult",))
    return store.regenerate_family_code(current_user.id)


@app.post(
    "/api/family-link/connect",
    response_model=FamilyLinkMember,
    status_code=201,
    tags=["Family Pairing"],
)
def connect_family_member(
    payload: FamilyConnectInput,
    current_user: Profile = Depends(require_auth),
) -> FamilyLinkMember:
    """Family member or caregiver enters a senior citizen's code to link accounts."""
    _require_role(current_user, ("family", "caregiver"))
    try:
        link = store.connect_with_family_code(payload.code, current_user)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    store.add_notification(
        target_role="older_adult",
        request_id=None,
        severity="success",
        title="Family member connected",
        message=f"{current_user.name} ({current_user.role_label}) connected to your Care Circle using your family code.",
    )
    broadcaster.publish(
        "family_connected",
        patient_id=link.patient_id,
        title="Family member connected",
        message=f"{current_user.name} connected via your family code.",
        actor=current_user.name,
        severity="success",
    )
    return link


@app.get("/api/family-link/members", response_model=FamilyLinksResult, tags=["Family Pairing"])
def get_family_links(
    current_user: Profile = Depends(require_auth),
) -> FamilyLinksResult:
    """Return my connect code + connected members (senior) or connected seniors (family/caregiver)."""
    if current_user.role == "older_adult":
        code_res = store.get_or_create_family_code(current_user.id)
        return FamilyLinksResult(
            my_code=code_res.code,
            linked_members=store.list_linked_members(current_user.id),
        )
    return FamilyLinksResult(
        my_code=None,
        linked_seniors=store.list_linked_seniors(current_user.id),
    )


# -------------------- Medical History --------------------
@app.get(
    "/api/medical-history/{patient_id}",
    response_model=MedicalHistory,
    tags=["Medical History"],
)
def get_medical_history(
    patient_id: str,
    current_user: Profile = Depends(require_auth),
) -> MedicalHistory:
    _ensure_patient_access(current_user, patient_id)
    history = store.get_medical_history(patient_id)
    if not history:
        raise HTTPException(status_code=404, detail="Medical history not found for this patient.")
    return history


# -------------------- Authorised People --------------------
@app.get(
    "/api/authorised-people",
    response_model=list[AuthorisedPerson],
    tags=["Authorised People"],
)
def list_authorised_people(
    _current_user: Profile = Depends(require_auth),
) -> list[AuthorisedPerson]:
    return store.list_authorised_people()


@app.post(
    "/api/authorised-people",
    response_model=AuthorisedPerson,
    status_code=201,
    tags=["Authorised People"],
)
def add_authorised_person(
    payload: AuthorisedPersonCreate,
    current_user: Profile = Depends(require_auth),
) -> AuthorisedPerson:
    _require_role(current_user, ("older_adult", "family"))
    return store.add_authorised_person(payload)


@app.delete(
    "/api/authorised-people/{person_id}",
    response_model=AuthorisedPerson,
    tags=["Authorised People"],
)
def delete_authorised_person(
    person_id: str,
    current_user: Profile = Depends(require_auth),
) -> AuthorisedPerson:
    _require_role(current_user, ("older_adult", "family"))
    try:
        removed = store.remove_authorised_person(person_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not removed:
        raise HTTPException(status_code=404, detail="Authorised person not found.")
    return removed


# -------------------- AI Request Analysis --------------------
@app.post(
    "/api/requests/analyze",
    response_model=AnalyzeRequestResult,
    tags=["AI Assistant"],
)
async def analyze_help_request(
    payload: AnalyzeRequestInput,
    request: Request,
    _current_user: Profile = Depends(require_auth),
) -> AnalyzeRequestResult:
    """
    Understand an older adult's help request, detect missing information
    (destination / time), and return polite clarification questions.
    """
    _check_rate_limit(request)
    return await analyze_request(payload)


# -------------------- Care Requests --------------------
@app.get("/api/requests", response_model=list[CareRequest], tags=["Care Requests"])
def list_requests(
    status: str | None = Query(default=None, description="Filter by status"),
    assigned_to: str | None = Query(default=None, description="Filter by caregiver name"),
    _current_user: Profile = Depends(require_auth),
) -> list[CareRequest]:
    return store.list_requests(status=status, assigned_to=assigned_to)


@app.get("/api/requests/{request_id}", response_model=CareRequest, tags=["Care Requests"])
def get_request(
    request_id: str,
    _current_user: Profile = Depends(require_auth),
) -> CareRequest:
    task = store.get_request(request_id)
    if not task:
        raise HTTPException(status_code=404, detail="Care request not found.")
    return task


@app.post(
    "/api/requests",
    response_model=CareRequest,
    status_code=201,
    tags=["Care Requests"],
)
def create_request(
    payload: CareRequestCreate,
    current_user: Profile = Depends(require_auth),
) -> CareRequest:
    """
    Create a care request only AFTER the older adult confirms the details.
    """
    _ensure_patient_access(current_user, payload.patient_id)
    if not payload.confirmed_by_user:
        raise HTTPException(
            status_code=400,
            detail="Please confirm the request details first (set confirmed_by_user=true).",
        )
    if not store.has_profile(payload.patient_id):
        raise HTTPException(status_code=404, detail="Patient profile not found.")
    return store.create_request(payload)


@app.patch(
    "/api/requests/{request_id}/assign",
    response_model=CareRequest,
    tags=["Care Requests"],
)
def assign_caregiver(
    request_id: str,
    payload: AssignCaregiverInput,
    current_user: Profile = Depends(require_auth),
) -> CareRequest:
    _require_role(current_user, ("family", "caregiver"))
    task = store.get_request(request_id)
    if not task:
        raise HTTPException(status_code=404, detail="Care request not found.")
    if task.status == "completed":
        raise HTTPException(status_code=400, detail="Completed requests cannot be reassigned.")

    person = store.get_authorised_person(payload.person_id)
    if not person:
        raise HTTPException(status_code=404, detail="Selected caregiver is not on the authorised list.")

    task.assigned_person_id = person.id
    task.assigned_to = person.name
    task.status = "assigned"
    task.updated_at = utc_now_iso()
    task.status_note = payload.note.strip() if payload.note else (
        f"Assigned to {person.name} ({person.relation}). Waiting for acceptance."
    )
    task = store.update_request(task)

    store.add_notification(
        target_role="caregiver",
        request_id=task.id,
        severity="info",
        title="New task assigned to you",
        message=f"{task.title} — {task.destination} ({task.preferred_time}).",
    )
    store.add_notification(
        target_role="older_adult",
        request_id=task.id,
        severity="info",
        title="Caregiver assigned",
        message=f"{person.name} has been asked to help with your {task.category.lower()} request.",
    )
    return task


@app.patch(
    "/api/requests/{request_id}/status",
    response_model=CareRequest,
    tags=["Care Requests"],
)
def update_request_status(
    request_id: str,
    payload: UpdateStatusInput,
    current_user: Profile = Depends(require_auth),
) -> CareRequest:
    _require_role(current_user, ("family", "caregiver"))
    task = store.get_request(request_id)
    if not task:
        raise HTTPException(status_code=404, detail="Care request not found.")

    if payload.action == "accept":
        if task.status == "completed":
            raise HTTPException(status_code=400, detail="This request is already completed.")
        task.status = "accepted"
        task.assigned_to = payload.actor_name
        matched = next(
            (p for p in store.list_authorised_people() if p.name.lower() == payload.actor_name.lower()),
            None,
        )
        if matched:
            task.assigned_person_id = matched.id
        task.status_note = (
            payload.note.strip()
            if payload.note
            else f"{payload.actor_name} accepted this request."
        )
        store.add_notification(
            target_role="older_adult",
            request_id=task.id,
            severity="success",
            title="Help request accepted",
            message=f"{payload.actor_name} accepted: {task.title} ({task.preferred_time}).",
        )
        store.add_notification(
            target_role="family",
            request_id=task.id,
            severity="success",
            title="Task accepted",
            message=f"{payload.actor_name} accepted \"{task.title}\".",
        )

    elif payload.action == "reject":
        if task.status == "completed":
            raise HTTPException(status_code=400, detail="Completed requests cannot be rejected.")
        reason = f" Reason: {payload.note.strip()}" if payload.note else ""
        if task.urgency == "Urgent":
            task.assigned_person_id = None
            task.assigned_to = "Not assigned yet"
            return escalate_single_request(
                store,
                task,
                f"{payload.actor_name} declined ({task.urgency}).{reason} Auto-escalated to authorised family contact.",
            )
        task.status = "pending"
        task.assigned_person_id = None
        task.assigned_to = "Not assigned yet"
        task.status_note = f"{payload.actor_name} could not accept.{reason} Returned for reassignment."
        store.add_notification(
            target_role="family",
            request_id=task.id,
            severity="warning",
            title="Caregiver declined — please reassign",
            message=f"{payload.actor_name} declined \"{task.title}\".{reason}",
        )

    elif payload.action == "complete":
        if task.status != "accepted":
            raise HTTPException(
                status_code=400,
                detail="Only an accepted task can be marked completed.",
            )
        task.status = "completed"
        task.status_note = (
            payload.note.strip()
            if payload.note
            else f"Confirmed completed by {payload.actor_name}."
        )
        store.add_notification(
            target_role="older_adult",
            request_id=task.id,
            severity="success",
            title="Request completed",
            message=f"{payload.actor_name} marked \"{task.title}\" as completed.",
        )
        store.add_notification(
            target_role="family",
            request_id=task.id,
            severity="success",
            title="Task completed",
            message=f"{payload.actor_name} confirmed completion of \"{task.title}\".",
        )

    task.updated_at = utc_now_iso()
    task = store.update_request(task)
    return task


@app.post(
    "/api/requests/{request_id}/escalate",
    response_model=CareRequest,
    tags=["Escalation"],
)
def escalate_request(
    request_id: str,
    payload: EscalateInput,
    _current_user: Profile = Depends(require_auth),
) -> CareRequest:
    task = store.get_request(request_id)
    if not task:
        raise HTTPException(status_code=404, detail="Care request not found.")
    try:
        return escalate_single_request(store, task, payload.reason)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post(
    "/api/escalation/check",
    response_model=list[CareRequest],
    tags=["Escalation"],
)
def check_escalations(
    timeout_minutes: int | None = Query(default=None, ge=0, le=1440),
    _current_user: Profile = Depends(require_auth),
) -> list[CareRequest]:
    """Escalate any pending/assigned requests older than timeout_minutes."""
    return run_auto_escalation_check(store, timeout_minutes=timeout_minutes)


# -------------------- Daily Check-Ins --------------------
@app.get("/api/check-ins", response_model=list[CheckIn], tags=["Check-Ins"])
def list_check_ins(_current_user: Profile = Depends(require_auth)) -> list[CheckIn]:
    return store.list_check_ins()


@app.post(
    "/api/check-ins",
    response_model=CheckIn,
    status_code=201,
    tags=["Check-Ins"],
)
def create_check_in(
    payload: CheckInCreate,
    current_user: Profile = Depends(require_auth),
) -> CheckIn:
    _ensure_patient_access(current_user, payload.patient_id)
    if not store.has_profile(payload.patient_id):
        raise HTTPException(status_code=404, detail="Patient profile not found.")
    created = store.create_check_in(payload)
    broadcaster.publish(
        "check_in_created",
        patient_id=created.patient_id,
        title="Daily check-in updated",
        message=f"{current_user.name} checked in as {'feeling fine' if created.state == 'fine' else 'requesting a check-in'}.",
        actor=current_user.name,
        severity="success" if created.state == "fine" else "warning",
    )
    return created


# -------------------- Notifications --------------------
@app.get(
    "/api/notifications",
    response_model=list[NotificationItem],
    tags=["Notifications"],
)
def list_notifications(
    role: UserRole | None = Query(default=None),
    unread_only: bool = Query(default=False),
    _current_user: Profile = Depends(require_auth),
) -> list[NotificationItem]:
    return store.list_notifications(role=role, unread_only=unread_only)


@app.post(
    "/api/notifications/read-all",
    response_model=MarkAllReadResult,
    tags=["Notifications"],
)
def mark_all_notifications_read(
    role: UserRole | None = Query(default=None),
    _current_user: Profile = Depends(require_auth),
) -> MarkAllReadResult:
    """Mark all unread notifications as read, optionally scoped to one role."""
    updated_count = store.mark_all_notifications_read(role=role)
    return MarkAllReadResult(updated_count=updated_count, role=role)


@app.post(
    "/api/notifications/{notification_id}/read",
    response_model=NotificationItem,
    tags=["Notifications"],
)
def mark_notification_read(
    notification_id: str,
    _current_user: Profile = Depends(require_auth),
) -> NotificationItem:
    item = store.mark_notification_read(notification_id)
    if not item:
        raise HTTPException(status_code=404, detail="Notification not found.")
    return item


# -------------------- Test Pharmacies & Orders --------------------
@app.get("/api/pharmacies", response_model=list[Pharmacy], tags=["Pharmacies"])
def list_pharmacies(_current_user: Profile = Depends(require_auth)) -> list[Pharmacy]:
    """Return clearly labeled test partner pharmacies for demo orders."""
    return store.list_pharmacies()


@app.get(
    "/api/pharmacy-orders",
    response_model=list[PharmacyOrder],
    tags=["Pharmacies"],
)
def list_pharmacy_orders(
    status: str | None = Query(default=None, description="Filter by order status"),
    patient_id: str | None = Query(default=None, description="Filter by patient ID"),
    _current_user: Profile = Depends(require_auth),
) -> list[PharmacyOrder]:
    return store.list_pharmacy_orders(status=status, patient_id=patient_id)


@app.post(
    "/api/pharmacy-orders",
    response_model=PharmacyOrder,
    status_code=201,
    tags=["Pharmacies"],
)
def create_pharmacy_order(
    payload: PharmacyOrderCreate,
    current_user: Profile = Depends(require_auth),
) -> PharmacyOrder:
    """Create a simulated test pharmacy order after explicit user confirmation."""
    _ensure_patient_access(current_user, payload.patient_id)
    if not payload.confirmed_by_user:
        raise HTTPException(
            status_code=400,
            detail="Please confirm the pharmacy order details first (set confirmed_by_user=true).",
        )
    if not store.has_profile(payload.patient_id):
        raise HTTPException(status_code=404, detail="Patient profile not found.")
    pharmacy = store.get_pharmacy(payload.pharmacy_id)
    if not pharmacy:
        raise HTTPException(status_code=404, detail="Selected test pharmacy not found.")
    if payload.fulfillment == "delivery" and not pharmacy.supports_delivery:
        raise HTTPException(
            status_code=400,
            detail="Selected test pharmacy does not support home delivery. Choose caregiver pickup.",
        )
    return store.create_pharmacy_order(payload, pharmacy)


@app.patch(
    "/api/pharmacy-orders/{order_id}/status",
    response_model=PharmacyOrder,
    tags=["Pharmacies"],
)
def update_pharmacy_order_status(
    order_id: str,
    payload: PharmacyOrderStatusUpdate,
    _current_user: Profile = Depends(require_auth),
) -> PharmacyOrder:
    """Advance or cancel a test pharmacy order following valid status transitions."""
    try:
        updated = store.update_pharmacy_order_status(
            order_id,
            payload.status,
            note=payload.note,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not updated:
        raise HTTPException(status_code=404, detail="Pharmacy order not found.")
    return updated


# -------------------- Phase 2: Medications & Logs --------------------
@app.get(
    "/api/medications",
    response_model=list[MedicationWithStatus],
    tags=["Medications"],
)
def list_medications(
    patient_id: str = Query(default="older_adult"),
    log_date: str | None = Query(default=None),
    current_user: Profile = Depends(require_auth),
) -> list[MedicationWithStatus]:
    _ensure_patient_access(current_user, patient_id)
    return store.list_medications(patient_id=patient_id, log_date=log_date)


@app.post(
    "/api/medications",
    response_model=Medication,
    status_code=201,
    tags=["Medications"],
)
def create_medication(
    payload: MedicationCreate,
    current_user: Profile = Depends(require_auth),
) -> Medication:
    _require_role(current_user, ("family", "caregiver"))
    if not store.has_profile(payload.patient_id):
        raise HTTPException(status_code=404, detail="Patient profile not found.")
    return store.create_medication(payload)


@app.patch(
    "/api/medications/{med_id}",
    response_model=Medication,
    tags=["Medications"],
)
def update_medication(
    med_id: str,
    payload: MedicationUpdate,
    current_user: Profile = Depends(require_auth),
) -> Medication:
    _require_role(current_user, ("family", "caregiver"))
    updated = store.update_medication(med_id, payload)
    if not updated:
        raise HTTPException(status_code=404, detail="Medication not found.")
    return updated


@app.delete(
    "/api/medications/{med_id}",
    response_model=Medication,
    tags=["Medications"],
)
def delete_medication(
    med_id: str,
    current_user: Profile = Depends(require_auth),
) -> Medication:
    _require_role(current_user, ("family", "caregiver"))
    removed = store.delete_medication(med_id)
    if not removed:
        raise HTTPException(status_code=404, detail="Medication not found.")
    return removed


@app.post(
    "/api/medications/{med_id}/log",
    response_model=MedicationLog,
    tags=["Medications"],
)
def log_medication(
    med_id: str,
    payload: MedicationLogCreate,
    _current_user: Profile = Depends(require_auth),
) -> MedicationLog:
    logged = store.log_medication(med_id, payload)
    if not logged:
        raise HTTPException(status_code=404, detail="Medication not found.")
    return logged


@app.get(
    "/api/medication-logs",
    response_model=list[MedicationLog],
    tags=["Medications"],
)
def list_medication_logs(
    patient_id: str = Query(default="older_adult"),
    log_date: str | None = Query(default=None),
    current_user: Profile = Depends(require_auth),
) -> list[MedicationLog]:
    _ensure_patient_access(current_user, patient_id)
    return store.list_medication_logs(patient_id=patient_id, log_date=log_date)


@app.post(
    "/api/medications/check-missed",
    response_model=list[MedicationLog],
    tags=["Medications"],
)
def check_missed_medications(
    patient_id: str = Query(default="older_adult"),
    current_user: Profile = Depends(require_auth),
) -> list[MedicationLog]:
    _ensure_patient_access(current_user, patient_id)
    return store.check_missed_medications(patient_id=patient_id)


# -------------------- Phase 2: Appointments --------------------
@app.get(
    "/api/appointments",
    response_model=list[Appointment],
    tags=["Appointments"],
)
def list_appointments(
    patient_id: str = Query(default="older_adult"),
    current_user: Profile = Depends(require_auth),
) -> list[Appointment]:
    _ensure_patient_access(current_user, patient_id)
    return store.list_appointments(patient_id=patient_id)


@app.post(
    "/api/appointments",
    response_model=Appointment,
    status_code=201,
    tags=["Appointments"],
)
def create_appointment(
    payload: AppointmentCreate,
    current_user: Profile = Depends(require_auth),
) -> Appointment:
    _ensure_patient_access(current_user, payload.patient_id)
    if not store.has_profile(payload.patient_id):
        raise HTTPException(status_code=404, detail="Patient profile not found.")
    appt = store.create_appointment(payload)
    broadcaster.publish(
        "appointment_created",
        patient_id=appt.patient_id,
        title="Appointment scheduled",
        message=f"{appt.doctor_name} on {appt.appointment_date} at {appt.appointment_time}.",
        actor=current_user.name,
        severity="info",
    )
    return appt


@app.patch(
    "/api/appointments/{appointment_id}",
    response_model=Appointment,
    tags=["Appointments"],
)
def update_appointment(
    appointment_id: str,
    payload: AppointmentUpdate,
    _current_user: Profile = Depends(require_auth),
) -> Appointment:
    updated = store.update_appointment(appointment_id, payload)
    if not updated:
        raise HTTPException(status_code=404, detail="Appointment not found.")
    return updated


@app.delete(
    "/api/appointments/{appointment_id}",
    response_model=Appointment,
    tags=["Appointments"],
)
def delete_appointment(
    appointment_id: str,
    _current_user: Profile = Depends(require_auth),
) -> Appointment:
    removed = store.delete_appointment(appointment_id)
    if not removed:
        raise HTTPException(status_code=404, detail="Appointment not found.")
    return removed


@app.post(
    "/api/appointments/check-reminders",
    response_model=list[Appointment],
    tags=["Appointments"],
)
def check_appointment_reminders(
    patient_id: str = Query(default="older_adult"),
    current_user: Profile = Depends(require_auth),
) -> list[Appointment]:
    _ensure_patient_access(current_user, patient_id)
    return store.check_appointment_reminders(patient_id=patient_id)


# -------------------- Phase 2: Conversational AI Care Assistant --------------------
@app.post(
    "/api/assistant/chat",
    response_model=AssistantChatResult,
    tags=["AI Assistant"],
)
async def assistant_chat(
    payload: AssistantChatInput,
    request: Request,
    current_user: Profile = Depends(require_auth),
) -> AssistantChatResult:
    _check_rate_limit(request)
    _ensure_patient_access(current_user, payload.patient_id)
    if not store.has_profile(payload.patient_id):
        raise HTTPException(status_code=404, detail="Patient profile not found.")
    return await chat_with_assistant(payload, store)


@app.post(
    "/api/assistant/voice",
    response_model=AssistantChatResult,
    tags=["AI Assistant"],
)
async def assistant_voice(
    payload: AssistantVoiceInput,
    request: Request,
    current_user: Profile = Depends(require_auth),
) -> AssistantChatResult:
    """Transcribe raw microphone audio via Gemini and run the Care Circle Voice Action Agent."""
    _check_rate_limit(request)
    _ensure_patient_access(current_user, payload.patient_id)
    if not store.has_profile(payload.patient_id):
        raise HTTPException(status_code=404, detail="Patient profile not found.")
    try:
        transcript = await transcribe_audio_with_gemini(
            audio_base64=payload.audio_base64,
            mime_type=payload.mime_type,
            language=payload.language,
        )
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Could not process voice audio ({type(exc).__name__}). Please try again.",
        ) from exc
    if not transcript:
        raise HTTPException(status_code=400, detail="No speech detected in the recording. Please try speaking again.")
    result = await chat_with_assistant(
        AssistantChatInput(
            message=transcript,
            patient_id=payload.patient_id,
            language=payload.language,
            history=[],
        ),
        store,
    )
    result.transcript = transcript
    return result


@app.post("/api/assistant/speak", tags=["AI Assistant"])
def assistant_speak(
    payload: AssistantSpeakInput,
    request: Request,
    _current_user: Profile = Depends(require_auth),
) -> Response:
    """Generate natural Hindi/English MP3 voice audio (works reliably inside Android APK WebViews)."""
    _check_rate_limit(request)
    from gtts import gTTS

    text = re.sub(r"[•*#_`]+", " ", payload.text).strip()
    if not text:
        raise HTTPException(status_code=400, detail="Text is required.")
    is_hindi = payload.language == "hi-IN" or bool(re.search(r"[\u0900-\u097F]", text))
    lang_code = "hi" if is_hindi else "en"
    tld = "co.in"
    try:
        buf = io.BytesIO()
        gTTS(text=text, lang=lang_code, tld=tld, slow=False).write_to_fp(buf)
        return Response(content=buf.getvalue(), media_type="audio/mpeg")
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Voice synthesis failed ({type(exc).__name__}).",
        ) from exc


# -------------------- Autonomous AI Coordination & SOS --------------------
@app.post("/api/automation/run-checks", tags=["Automation"])
def run_automation_checks(
    patient_id: str = Query(default="older_adult"),
    timeout_minutes: int | None = Query(default=None, ge=0, le=1440),
    current_user: Profile = Depends(require_auth),
) -> dict[str, object]:
    """Automatically detect missed medicines/appointments, assign caregiver, and escalate timeouts."""
    _ensure_patient_access(current_user, patient_id)
    return run_autonomous_coordination(
        store,
        patient_id=patient_id,
        timeout_minutes=timeout_minutes,
    )


@app.post("/api/emergency/sos", response_model=CareRequest, status_code=201, tags=["Automation"])
def trigger_emergency_sos(
    patient_id: str = Query(default="older_adult"),
    reason: str = Query(default="1-Tap Emergency SOS pressed by senior citizen.", max_length=240),
    current_user: Profile = Depends(require_auth),
) -> CareRequest:
    """Trigger immediate SOS coordination: auto-assign caregiver or escalate to family/trusted contact."""
    _ensure_patient_access(current_user, patient_id)
    if not store.has_profile(patient_id):
        raise HTTPException(status_code=404, detail="Patient profile not found.")
    req = create_and_assign_care_task(
        data_store=store,
        patient_id=patient_id,
        category="Emergency",
        title="Emergency SOS Alert",
        details=reason,
        destination="Home",
        preferred_time="Immediately",
        urgency="Urgent",
    )
    broadcaster.publish(
        "emergency_sos",
        patient_id=patient_id,
        title="EMERGENCY SOS ALERT",
        message=f"{current_user.name}: {reason}",
        actor=current_user.name,
        severity="urgent",
    )
    return req


# -------------------- Olostep Web Data API (Server-Side, Auth Required) --------------------
@app.post("/api/olostep/scrapes", tags=["Olostep"])
async def olostep_create_scrape(
    payload: OlostepScrapeRequest,
    request: Request,
    _current_user: Profile = Depends(require_auth),
) -> dict[str, object]:
    """Create a synchronous Olostep scrape using the server-side OLOSTEP_API_KEY."""
    _check_rate_limit(request)
    try:
        return await olostep_service.create_scrape(
            url_to_scrape=payload.url_to_scrape,
            formats=payload.formats,
        )
    except olostep_service.OlostepNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Olostep API returned HTTP {exc.response.status_code}.",
        ) from exc
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Could not reach Olostep API: {type(exc).__name__}",
        ) from exc


@app.get("/api/olostep/scrapes/{scrape_id}", tags=["Olostep"])
async def olostep_get_scrape(
    scrape_id: str,
    _current_user: Profile = Depends(require_auth),
) -> dict[str, object]:
    """Get an existing Olostep scrape by scrape_id."""
    try:
        return await olostep_service.get_scrape(scrape_id)
    except olostep_service.OlostepNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Olostep API returned HTTP {exc.response.status_code}.",
        ) from exc
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Could not reach Olostep API: {type(exc).__name__}",
        ) from exc


@app.get("/api/olostep/retrieve", tags=["Olostep"])
async def olostep_retrieve(
    retrieve_id: str = Query(..., min_length=1),
    formats: list[OlostepRetrieveFormat] | None = Query(default=None),
    _current_user: Profile = Depends(require_auth),
) -> dict[str, object]:
    """Retrieve stored Olostep content by retrieve_id."""
    try:
        return await olostep_service.retrieve_content(
            retrieve_id=retrieve_id,
            formats=formats,
        )
    except olostep_service.OlostepNotConfiguredError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Olostep API returned HTTP {exc.response.status_code}.",
        ) from exc
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Could not reach Olostep API: {type(exc).__name__}",
        ) from exc


# -------------------- Audit Helper --------------------
@app.post("/api/admin/reset-demo-data", tags=["Audit / Dev"])
def reset_demo_data() -> dict[str, str]:
    """Reset in-memory seed data during manual testing (disabled in production or on Supabase)."""
    if config.IS_PRODUCTION or not config.ENABLE_DEV_RESET:
        raise HTTPException(status_code=403, detail="Demo reset is disabled in production.")
    try:
        store.reset_seed_data()
    except NotImplementedError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"status": "reset", "message": "Seed demo data restored."}
