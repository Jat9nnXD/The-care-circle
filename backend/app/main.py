r"""
The Care Circle — FastAPI Backend Entry Point

Run locally from the backend/ folder:
    .\venv\Scripts\Activate.ps1
    uvicorn app.main:app --reload --port 8000

Interactive API test page (Swagger UI):
    http://localhost:8000/docs
"""

from collections import defaultdict
import time
import httpx
from fastapi import FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import config, olostep_service
from .ai_service import analyze_request, chat_with_assistant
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
    AuthorisedPerson,
    AuthorisedPersonCreate,
    AuthSessionResult,
    CareRequest,
    CareRequestCreate,
    CheckIn,
    CheckInCreate,
    EscalateInput,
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
    SendOtpInput,
    SendOtpResult,
    UpdateStatusInput,
    UserRole,
    VerifyOtpInput,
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
)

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


# -------------------- Phone + OTP Authentication --------------------
@app.post("/api/auth/send-otp", response_model=SendOtpResult, tags=["Auth"])
def send_otp(payload: SendOtpInput, request: Request) -> SendOtpResult:
    _check_rate_limit(request)
    existing = store.get_profile_by_phone(payload.phone)
    if payload.mode == "login" and not existing:
        raise HTTPException(
            status_code=404,
            detail="This phone number is not registered yet. Please tap Register first.",
        )
    if payload.mode == "register" and existing:
        raise HTTPException(
            status_code=409,
            detail="This phone number is already registered. Please log in instead.",
        )

    norm_phone, raw_otp = store.create_otp(payload.phone, payload.mode)
    return SendOtpResult(
        phone=norm_phone,
        mode=payload.mode,
        delivery_mode="dev_preview",
        message=(
            f"Development mode (no SMS gateway configured): "
            f"use verification code {raw_otp} for {norm_phone}."
        ),
        dev_otp=raw_otp,
        expires_in_seconds=300,
    )


@app.post("/api/auth/verify-otp", response_model=AuthSessionResult, tags=["Auth"])
def verify_otp(payload: VerifyOtpInput, request: Request) -> AuthSessionResult:
    _check_rate_limit(request)
    try:
        norm_phone = store.verify_otp(payload.phone, payload.otp, payload.mode)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    is_new_user = False
    if payload.mode == "register":
        if not payload.name or len(payload.name.strip()) < 2:
            raise HTTPException(status_code=400, detail="Full name is required to register.")
        try:
            user = store.register_profile(
                phone=norm_phone,
                name=payload.name.strip(),
                role=payload.role or "older_adult",
                age=payload.age,
                blood_group=payload.blood_group,
            )
        except ValueError as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        is_new_user = True
    else:
        user = store.get_profile_by_phone(norm_phone)
        if not user:
            raise HTTPException(status_code=404, detail="Account not found.")

    token = store.create_session(user.id)
    return AuthSessionResult(token=token, user=user, is_new_user=is_new_user)


@app.get("/api/auth/me", response_model=Profile, tags=["Auth"])
def get_current_user(authorization: str | None = Header(default=None)) -> Profile:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing session token.")
    token = authorization.split(" ", 1)[1].strip()
    user = store.get_session_user(token)
    if not user:
        raise HTTPException(status_code=401, detail="Session expired or invalid.")
    return user


@app.post("/api/auth/logout", tags=["Auth"])
def logout_user(authorization: str | None = Header(default=None)) -> dict[str, bool]:
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        store.delete_session(token)
    return {"ok": True}


# -------------------- Profiles --------------------
@app.get("/api/profiles", response_model=list[Profile], tags=["Profiles"])
def list_profiles() -> list[Profile]:
    """Return the three demo user role profiles (Older Adult, Family, Caregiver)."""
    return store.list_profiles()


# -------------------- Medical History --------------------
@app.get(
    "/api/medical-history/{patient_id}",
    response_model=MedicalHistory,
    tags=["Medical History"],
)
def get_medical_history(patient_id: str) -> MedicalHistory:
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
def list_authorised_people() -> list[AuthorisedPerson]:
    return store.list_authorised_people()


@app.post(
    "/api/authorised-people",
    response_model=AuthorisedPerson,
    status_code=201,
    tags=["Authorised People"],
)
def add_authorised_person(payload: AuthorisedPersonCreate) -> AuthorisedPerson:
    return store.add_authorised_person(payload)


@app.delete(
    "/api/authorised-people/{person_id}",
    response_model=AuthorisedPerson,
    tags=["Authorised People"],
)
def delete_authorised_person(person_id: str) -> AuthorisedPerson:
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
async def analyze_help_request(payload: AnalyzeRequestInput, request: Request) -> AnalyzeRequestResult:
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
) -> list[CareRequest]:
    return store.list_requests(status=status, assigned_to=assigned_to)


@app.get("/api/requests/{request_id}", response_model=CareRequest, tags=["Care Requests"])
def get_request(request_id: str) -> CareRequest:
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
def create_request(payload: CareRequestCreate) -> CareRequest:
    """
    Create a care request only AFTER the older adult confirms the details.
    """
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
def assign_caregiver(request_id: str, payload: AssignCaregiverInput) -> CareRequest:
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
def update_request_status(request_id: str, payload: UpdateStatusInput) -> CareRequest:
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
        task.status = "pending"
        task.assigned_person_id = None
        task.assigned_to = "Not assigned yet"
        reason = f" Reason: {payload.note.strip()}" if payload.note else ""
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
def escalate_request(request_id: str, payload: EscalateInput) -> CareRequest:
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
) -> list[CareRequest]:
    """Escalate any pending/assigned requests older than timeout_minutes."""
    return run_auto_escalation_check(store, timeout_minutes=timeout_minutes)


# -------------------- Daily Check-Ins --------------------
@app.get("/api/check-ins", response_model=list[CheckIn], tags=["Check-Ins"])
def list_check_ins() -> list[CheckIn]:
    return store.list_check_ins()


@app.post(
    "/api/check-ins",
    response_model=CheckIn,
    status_code=201,
    tags=["Check-Ins"],
)
def create_check_in(payload: CheckInCreate) -> CheckIn:
    if not store.has_profile(payload.patient_id):
        raise HTTPException(status_code=404, detail="Patient profile not found.")
    return store.create_check_in(payload)


# -------------------- Notifications --------------------
@app.get(
    "/api/notifications",
    response_model=list[NotificationItem],
    tags=["Notifications"],
)
def list_notifications(
    role: UserRole | None = Query(default=None),
    unread_only: bool = Query(default=False),
) -> list[NotificationItem]:
    return store.list_notifications(role=role, unread_only=unread_only)


@app.post(
    "/api/notifications/read-all",
    response_model=MarkAllReadResult,
    tags=["Notifications"],
)
def mark_all_notifications_read(
    role: UserRole | None = Query(default=None),
) -> MarkAllReadResult:
    """Mark all unread notifications as read, optionally scoped to one role."""
    updated_count = store.mark_all_notifications_read(role=role)
    return MarkAllReadResult(updated_count=updated_count, role=role)


@app.post(
    "/api/notifications/{notification_id}/read",
    response_model=NotificationItem,
    tags=["Notifications"],
)
def mark_notification_read(notification_id: str) -> NotificationItem:
    item = store.mark_notification_read(notification_id)
    if not item:
        raise HTTPException(status_code=404, detail="Notification not found.")
    return item


# -------------------- Test Pharmacies & Orders --------------------
@app.get("/api/pharmacies", response_model=list[Pharmacy], tags=["Pharmacies"])
def list_pharmacies() -> list[Pharmacy]:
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
) -> list[PharmacyOrder]:
    return store.list_pharmacy_orders(status=status, patient_id=patient_id)


@app.post(
    "/api/pharmacy-orders",
    response_model=PharmacyOrder,
    status_code=201,
    tags=["Pharmacies"],
)
def create_pharmacy_order(payload: PharmacyOrderCreate) -> PharmacyOrder:
    """Create a simulated test pharmacy order after explicit user confirmation."""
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
) -> list[MedicationWithStatus]:
    return store.list_medications(patient_id=patient_id, log_date=log_date)


@app.post(
    "/api/medications",
    response_model=Medication,
    status_code=201,
    tags=["Medications"],
)
def create_medication(payload: MedicationCreate) -> Medication:
    if not store.has_profile(payload.patient_id):
        raise HTTPException(status_code=404, detail="Patient profile not found.")
    return store.create_medication(payload)


@app.patch(
    "/api/medications/{med_id}",
    response_model=Medication,
    tags=["Medications"],
)
def update_medication(med_id: str, payload: MedicationUpdate) -> Medication:
    updated = store.update_medication(med_id, payload)
    if not updated:
        raise HTTPException(status_code=404, detail="Medication not found.")
    return updated


@app.delete(
    "/api/medications/{med_id}",
    response_model=Medication,
    tags=["Medications"],
)
def delete_medication(med_id: str) -> Medication:
    removed = store.delete_medication(med_id)
    if not removed:
        raise HTTPException(status_code=404, detail="Medication not found.")
    return removed


@app.post(
    "/api/medications/{med_id}/log",
    response_model=MedicationLog,
    tags=["Medications"],
)
def log_medication(med_id: str, payload: MedicationLogCreate) -> MedicationLog:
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
) -> list[MedicationLog]:
    return store.list_medication_logs(patient_id=patient_id, log_date=log_date)


@app.post(
    "/api/medications/check-missed",
    response_model=list[MedicationLog],
    tags=["Medications"],
)
def check_missed_medications(
    patient_id: str = Query(default="older_adult"),
) -> list[MedicationLog]:
    return store.check_missed_medications(patient_id=patient_id)


# -------------------- Phase 2: Appointments --------------------
@app.get(
    "/api/appointments",
    response_model=list[Appointment],
    tags=["Appointments"],
)
def list_appointments(
    patient_id: str = Query(default="older_adult"),
) -> list[Appointment]:
    return store.list_appointments(patient_id=patient_id)


@app.post(
    "/api/appointments",
    response_model=Appointment,
    status_code=201,
    tags=["Appointments"],
)
def create_appointment(payload: AppointmentCreate) -> Appointment:
    if not store.has_profile(payload.patient_id):
        raise HTTPException(status_code=404, detail="Patient profile not found.")
    return store.create_appointment(payload)


@app.patch(
    "/api/appointments/{appointment_id}",
    response_model=Appointment,
    tags=["Appointments"],
)
def update_appointment(appointment_id: str, payload: AppointmentUpdate) -> Appointment:
    updated = store.update_appointment(appointment_id, payload)
    if not updated:
        raise HTTPException(status_code=404, detail="Appointment not found.")
    return updated


@app.delete(
    "/api/appointments/{appointment_id}",
    response_model=Appointment,
    tags=["Appointments"],
)
def delete_appointment(appointment_id: str) -> Appointment:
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
) -> list[Appointment]:
    return store.check_appointment_reminders(patient_id=patient_id)


# -------------------- Phase 2: Conversational AI Care Assistant --------------------
@app.post(
    "/api/assistant/chat",
    response_model=AssistantChatResult,
    tags=["AI Assistant"],
)
async def assistant_chat(payload: AssistantChatInput, request: Request) -> AssistantChatResult:
    _check_rate_limit(request)
    if not store.has_profile(payload.patient_id):
        raise HTTPException(status_code=404, detail="Patient profile not found.")
    return await chat_with_assistant(payload, store)


# -------------------- Olostep Web Data API (Server-Side) --------------------
@app.post("/api/olostep/scrapes", tags=["Olostep"])
async def olostep_create_scrape(payload: OlostepScrapeRequest) -> dict[str, object]:
    """Create a synchronous Olostep scrape using the server-side OLOSTEP_API_KEY."""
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
async def olostep_get_scrape(scrape_id: str) -> dict[str, object]:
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
