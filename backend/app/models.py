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


class MarkAllReadResult(BaseModel):
    updated_count: int
    role: Optional[UserRole] = None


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


# -------------------- Phase 2: Medication Management --------------------
MedicationLogStatus = Literal["taken", "missed", "skipped"]


class Medication(BaseModel):
    id: str
    patient_id: str
    name: str
    dosage: str
    frequency: str
    schedule_time: str
    schedule_label: str
    purpose: str = ""
    instructions: str = ""
    is_critical: bool = True
    prescribed_by: str = ""
    active: bool = True
    created_at: str
    updated_at: str


class MedicationWithStatus(Medication):
    today_status: Literal["pending", "taken", "missed", "skipped"] = "pending"
    today_log_id: Optional[str] = None
    taken_at: Optional[str] = None


class MedicationCreate(BaseModel):
    patient_id: str = Field(default="older_adult", max_length=40)
    name: str = Field(min_length=2, max_length=120)
    dosage: str = Field(min_length=1, max_length=80)
    frequency: str = Field(min_length=2, max_length=80)
    schedule_time: str = Field(min_length=4, max_length=10, description="24h HH:MM e.g. 08:00")
    schedule_label: str = Field(min_length=2, max_length=120)
    purpose: str = Field(default="", max_length=160)
    instructions: str = Field(default="", max_length=300)
    is_critical: bool = True
    prescribed_by: str = Field(default="Dr. Arvind Kulkarni", max_length=100)

    _strip_med = field_validator("name", "dosage", "frequency", "schedule_time", "schedule_label")(
        _clean_text
    )


class MedicationUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    dosage: Optional[str] = Field(default=None, min_length=1, max_length=80)
    frequency: Optional[str] = Field(default=None, min_length=2, max_length=80)
    schedule_time: Optional[str] = Field(default=None, min_length=4, max_length=10)
    schedule_label: Optional[str] = Field(default=None, min_length=2, max_length=120)
    purpose: Optional[str] = Field(default=None, max_length=160)
    instructions: Optional[str] = Field(default=None, max_length=300)
    is_critical: Optional[bool] = None
    active: Optional[bool] = None


class MedicationLog(BaseModel):
    id: str
    medication_id: str
    patient_id: str
    log_date: str
    status: MedicationLogStatus
    taken_at: Optional[str] = None
    confirmed_by: str = "Asha Mehta"
    note: str = ""
    caregiver_notified: bool = False
    created_at: str


class MedicationLogCreate(BaseModel):
    status: MedicationLogStatus = "taken"
    log_date: Optional[str] = Field(default=None, max_length=20)
    confirmed_by: str = Field(default="Asha Mehta", min_length=2, max_length=80)
    note: str = Field(default="", max_length=240)


# -------------------- Phase 2: Appointment Management --------------------
AppointmentStatus = Literal["upcoming", "completed", "cancelled"]


class Appointment(BaseModel):
    id: str
    patient_id: str
    doctor_name: str
    specialty: str = ""
    clinic_name: str = ""
    appointment_date: str
    appointment_time: str
    details: str = ""
    status: AppointmentStatus = "upcoming"
    reminder_sent: bool = False
    created_at: str
    updated_at: str


class AppointmentCreate(BaseModel):
    patient_id: str = Field(default="older_adult", max_length=40)
    doctor_name: str = Field(min_length=2, max_length=100)
    specialty: str = Field(default="", max_length=80)
    clinic_name: str = Field(default="", max_length=120)
    appointment_date: str = Field(min_length=8, max_length=20)
    appointment_time: str = Field(min_length=4, max_length=20)
    details: str = Field(default="", max_length=400)

    _strip_appt = field_validator("doctor_name", "appointment_date", "appointment_time")(
        _clean_text
    )


class AppointmentUpdate(BaseModel):
    doctor_name: Optional[str] = Field(default=None, min_length=2, max_length=100)
    specialty: Optional[str] = Field(default=None, max_length=80)
    clinic_name: Optional[str] = Field(default=None, max_length=120)
    appointment_date: Optional[str] = Field(default=None, min_length=8, max_length=20)
    appointment_time: Optional[str] = Field(default=None, min_length=4, max_length=20)
    details: Optional[str] = Field(default=None, max_length=400)
    status: Optional[AppointmentStatus] = None


# -------------------- Phase 2: Conversational AI Care Assistant --------------------
class AssistantHistoryMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=1500)


class AssistantChatInput(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    patient_id: str = Field(default="older_adult", max_length=40)
    language: Literal["auto", "hi-IN", "en-IN"] = "auto"
    history: list[AssistantHistoryMessage] = Field(default_factory=list, max_length=12)

    @field_validator("message")
    @classmethod
    def check_message(cls, value: str) -> str:
        return _clean_text(value)


class VoiceActionResult(BaseModel):
    action_type: Literal[
        "log_medication",
        "check_in",
        "book_appointment",
        "create_request",
        "emergency_sos",
    ]
    label: str
    summary: str
    success: bool = True


class AssistantVoiceInput(BaseModel):
    audio_base64: str = Field(min_length=16, max_length=8_000_000)
    mime_type: str = Field(default="audio/webm", max_length=80)
    patient_id: str = Field(default="older_adult", max_length=40)
    language: Literal["auto", "hi-IN", "en-IN"] = "auto"


class AssistantSpeakInput(BaseModel):
    text: str = Field(min_length=1, max_length=800)
    language: Literal["auto", "hi-IN", "en-IN"] = "en-IN"


class AssistantChatResult(BaseModel):
    reply: str
    language_used: Literal["hi-IN", "en-IN"]
    source: Literal["gemini", "openai", "fallback"]
    escalated: bool = False
    escalation_message: Optional[str] = None
    suggested_tab: Optional[Literal["home", "medications", "search", "appointments", "assistant"]] = None
    safety_note: str
    actions_taken: list[VoiceActionResult] = Field(default_factory=list)
    transcript: Optional[str] = None


# -------------------- Phone + OTP Authentication & Registration --------------------
class SendOtpInput(BaseModel):
    phone: str = Field(min_length=7, max_length=25)
    mode: Literal["login", "register"] = "login"

    _strip_phone = field_validator("phone")(_clean_text)


class SendOtpResult(BaseModel):
    phone: str
    mode: Literal["login", "register"]
    delivery_mode: Literal["sms", "dev_preview"]
    message: str
    dev_otp: Optional[str] = None
    expires_in_seconds: int = 300


class VerifyOtpInput(BaseModel):
    phone: str = Field(min_length=7, max_length=25)
    otp: str = Field(min_length=4, max_length=8)
    mode: Literal["login", "register"] = "login"
    name: Optional[str] = Field(default=None, max_length=80)
    role: Optional[UserRole] = "older_adult"
    age: Optional[int] = Field(default=None, ge=1, le=129)
    blood_group: Optional[str] = Field(default=None, max_length=12)

    _strip_auth = field_validator("phone", "otp")(_clean_text)


class LoginInput(BaseModel):
    username: str = Field(min_length=2, max_length=60)
    password: str = Field(min_length=4, max_length=128)

    _strip_fields = field_validator("username")(_clean_text)


class RegisterInput(BaseModel):
    username: str = Field(min_length=3, max_length=60)
    password: str = Field(min_length=6, max_length=128)
    name: str = Field(min_length=2, max_length=80)
    role: UserRole = "older_adult"
    phone: str = Field(default="", max_length=25)
    age: Optional[int] = Field(default=None, ge=18, le=120)
    blood_group: Optional[str] = Field(default=None, max_length=10)

    _strip_fields = field_validator("username", "name")(_clean_text)


class AuthSessionResult(BaseModel):
    token: str
    user: Profile
    is_new_user: bool = False


# -------------------- Parent-to-Child / Caregiver Pairing Codes --------------------
class FamilyCodeResult(BaseModel):
    patient_id: str
    code: str
    updated_at: str


class FamilyConnectInput(BaseModel):
    code: str = Field(min_length=4, max_length=16)

    @field_validator("code")
    @classmethod
    def normalize_code(cls, value: str) -> str:
        cleaned = value.strip().upper().replace("-", "").replace(" ", "")
        if len(cleaned) < 4:
            raise ValueError("Please enter a valid connect code.")
        return cleaned


class FamilyLinkMember(BaseModel):
    id: str
    patient_id: str
    patient_name: str = ""
    member_user_id: str
    member_name: str
    member_role: Literal["family", "caregiver"]
    member_phone: str = ""
    created_at: str


class FamilyLinksResult(BaseModel):
    my_code: Optional[str] = None
    linked_seniors: list[FamilyLinkMember] = Field(default_factory=list)
    linked_members: list[FamilyLinkMember] = Field(default_factory=list)
