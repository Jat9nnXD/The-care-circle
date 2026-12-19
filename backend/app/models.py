"""Pydantic schemas for strict request/response validation."""

from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator


UserRole = Literal["older_adult", "family", "caregiver"]
TaskStatus = Literal["pending", "assigned", "accepted", "completed", "escalated"]
UrgencyLevel = Literal["Normal", "Important", "Urgent"]
CheckInState = Literal["fine", "need_check"]
PharmacyFulfillment = Literal["delivery", "pickup"]
PharmacyOrderStatus = Literal[
    "sent", "confirmed", "preparing", "ready", "delivered", "cancelled"
]

PHARMACY_ORDER_TRANSITIONS: dict[PharmacyOrderStatus, set[PharmacyOrderStatus]] = {
    "sent": {"confirmed", "cancelled"},
    "confirmed": {"preparing", "cancelled"},
    "preparing": {"ready", "cancelled"},
    "ready": {"delivered", "cancelled"},
    "delivered": set(),
    "cancelled": set(),
}


def _clean_text(value: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("Field cannot be blank.")
    return cleaned


class Profile(BaseModel):
    id: str
    role: UserRole
    initials: str
    name: str
    role_label: str
    subtitle: str
    phone: str


class Condition(BaseModel):
    name: str
    since: str
    note: str


class Medicine(BaseModel):
    name: str
    schedule: str
    purpose: str


class VisitRecord(BaseModel):
    date: str
    place: str
    summary: str


class MedicalHistory(BaseModel):
    patient_id: str
    patient_name: str
    age: int
    blood_group: str
    weight: str
    primary_doctor: str
    clinic_name: str
    doctor_phone: str
    allergies: list[str]
    conditions: list[Condition]
    medicines: list[Medicine]
    recent_visits: list[VisitRecord]
    updated_at: str


class AuthorisedPerson(BaseModel):
    id: str
    initials: str
    name: str
    relation: str
    role: str
    phone: str
    permissions: str
    primary: bool = False


class AuthorisedPersonCreate(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    relation: str = Field(min_length=2, max_length=50)
    phone: str = Field(min_length=7, max_length=25)
    role: str = Field(default="Authorised Helper", max_length=50)
    permissions: str = Field(
        default="Can receive help requests and coordinate assistance.",
        max_length=240,
    )

    _strip_fields = field_validator("name", "relation", "phone", "role", "permissions")(
        _clean_text
    )


class AnalyzeRequestInput(BaseModel):
    text: str = Field(min_length=2, max_length=500)
    preferred_category: Optional[str] = Field(default=None, max_length=50)
    known_destination: Optional[str] = Field(default=None, max_length=120)
    known_time: Optional[str] = Field(default=None, max_length=80)

    @field_validator("text")
    @classmethod
    def check_text(cls, value: str) -> str:
        return _clean_text(value)


class AnalyzeRequestResult(BaseModel):
    intent: str
    category: str
    description: str
    destination: Optional[str]
    preferred_time: Optional[str]
    urgency: UrgencyLevel
    missing_fields: list[str]
    clarification_questions: list[str]
    ready_to_confirm: bool
    confirmation_summary: str
    source: Literal["gemini", "openai", "fallback"]
    booking_disclaimer: str


class CareRequest(BaseModel):
    id: str
    patient_id: str
    category: str
    title: str
    details: str
    destination: str
    preferred_time: str
    urgency: UrgencyLevel
    status: TaskStatus
    assigned_person_id: Optional[str] = None
    assigned_to: str = "Not assigned yet"
    created_at: str
    updated_at: str
    created_epoch: float
    escalated_to: Optional[str] = None
    status_note: str


class CareRequestCreate(BaseModel):
    patient_id: str = Field(default="older_adult", max_length=40)
    category: str = Field(min_length=2, max_length=50)
    title: str = Field(min_length=3, max_length=200)
    details: str = Field(default="", max_length=500)
    destination: str = Field(min_length=2, max_length=120)
    preferred_time: str = Field(min_length=2, max_length=80)
    urgency: UrgencyLevel = "Normal"
    confirmed_by_user: bool = Field(
        default=False,
        description="Must be true before creating a care task.",
    )

    _strip_required = field_validator("category", "title", "destination", "preferred_time")(
        _clean_text
    )


class AssignCaregiverInput(BaseModel):
    person_id: str = Field(min_length=1, max_length=40)
    note: Optional[str] = Field(default=None, max_length=240)


class UpdateStatusInput(BaseModel):
    action: Literal["accept", "reject", "complete"]
    actor_name: str = Field(min_length=2, max_length=80)
    actor_role: Literal["family", "caregiver"]
    note: Optional[str] = Field(default=None, max_length=240)

    _strip_actor = field_validator("actor_name")(_clean_text)


class EscalateInput(BaseModel):
    reason: str = Field(
        default="No caregiver responded within the expected time.",
        min_length=3,
        max_length=240,
    )


class CheckIn(BaseModel):
    id: str
    patient_id: str
    patient_name: str
    state: CheckInState
    note: str
    created_at: str


class CheckInCreate(BaseModel):
    patient_id: str = Field(default="older_adult", max_length=40)
    state: CheckInState
    note: str = Field(default="", max_length=240)


class NotificationItem(BaseModel):
    id: str
    target_role: UserRole
    request_id: Optional[str] = None
    severity: Literal["info", "warning", "urgent", "success"]
    title: str
    message: str
    read: bool = False
    created_at: str


class Pharmacy(BaseModel):
    id: str
    name: str
    area: str
    phone: str
    distance_label: str
    hours_label: str
    supports_delivery: bool = True
    is_test_partner: bool = True
    available_medicines: list[str] = Field(default_factory=list)
    created_at: Optional[str] = None


class PharmacyOrder(BaseModel):
    id: str
    patient_id: str
    pharmacy_id: str
    pharmacy_name: str
    medicines: list[str]
    fulfillment: PharmacyFulfillment
    status: PharmacyOrderStatus
    notes: str = ""
    is_test_order: bool = True
    status_note: str = ""
    created_at: str
    updated_at: str


class PharmacyOrderCreate(BaseModel):
    patient_id: str = Field(default="older_adult", max_length=40)
    pharmacy_id: str = Field(min_length=1, max_length=80)
    medicines: list[str] = Field(min_length=1)
    fulfillment: PharmacyFulfillment = "delivery"
    notes: str = Field(default="", max_length=400)
    confirmed_by_user: bool = Field(
        default=False,
        description="Must be true before creating a test pharmacy order.",
    )

    _strip_pharmacy_id = field_validator("pharmacy_id")(_clean_text)

    @field_validator("medicines")
    @classmethod
    def check_medicines(cls, value: list[str]) -> list[str]:
        cleaned = [item.strip() for item in value if isinstance(item, str) and item.strip()]
        if not cleaned:
            raise ValueError("Please include at least one medicine.")
        return cleaned


class PharmacyOrderStatusUpdate(BaseModel):
    status: PharmacyOrderStatus
    note: Optional[str] = Field(default=None, max_length=240)


OlostepScrapeFormat = Literal[
    "html", "markdown", "json", "text", "raw_pdf", "screenshot"
]
OlostepRetrieveFormat = Literal["html", "markdown", "json"]


class OlostepScrapeRequest(BaseModel):
    url_to_scrape: str = Field(min_length=8, max_length=2048)
    formats: Optional[list[OlostepScrapeFormat]] = Field(
        default=None,
        description="Requested output formats (e.g., ['markdown']).",
    )

    @field_validator("url_to_scrape")
    @classmethod
    def check_url_scheme(cls, value: str) -> str:
        cleaned = _clean_text(value)
        if not (cleaned.startswith("https://") or cleaned.startswith("http://")):
            raise ValueError("url_to_scrape must start with http:// or https://.")
        return cleaned
