r"""
The Care Circle — FastAPI Backend Entry Point

Run locally from the backend/ folder:
    .\venv\Scripts\Activate.ps1
    uvicorn app.main:app --reload --port 8000

Interactive API test page (Swagger UI):
    http://localhost:8000/docs
"""

import httpx
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import config, olostep_service
from .ai_service import analyze_request
from .escalation import escalate_single_request, run_auto_escalation_check
from .models import (
    AnalyzeRequestInput,
    AnalyzeRequestResult,
    AssignCaregiverInput,
    AuthorisedPerson,
    AuthorisedPersonCreate,
    CareRequest,
    CareRequestCreate,
    CheckIn,
    CheckInCreate,
    EscalateInput,
    MedicalHistory,
    NotificationItem,
    OlostepRetrieveFormat,
    OlostepScrapeRequest,
    Pharmacy,
    PharmacyOrder,
    PharmacyOrderCreate,
    PharmacyOrderStatusUpdate,
    Profile,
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
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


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
        content={"detail": f"Could not reach Supabase database: {exc}"},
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
    }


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
async def analyze_help_request(payload: AnalyzeRequestInput) -> AnalyzeRequestResult:
    """
    Understand an older adult's help request, detect missing information
    (destination / time), and return polite clarification questions.
    """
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
    """Reset in-memory seed data during manual testing (disabled on Supabase)."""
    try:
        store.reset_seed_data()
    except NotImplementedError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"status": "reset", "message": "Seed demo data restored."}
