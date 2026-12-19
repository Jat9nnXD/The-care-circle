"""
In-memory data repository for backend auditing and local testing.

IMPORTANT: This layer is intentionally isolated so we can swap it to Supabase
(Postgres) right after the audit without changing any FastAPI route handlers.
"""

from datetime import datetime, timedelta, timezone
import hashlib
import secrets
import time
import uuid

from . import config
from .models import (
    PHARMACY_ORDER_TRANSITIONS,
    Appointment,
    AppointmentCreate,
    AppointmentUpdate,
    AuthorisedPerson,
    AuthorisedPersonCreate,
    CareRequest,
    CareRequestCreate,
    CheckIn,
    CheckInCreate,
    FamilyCodeResult,
    FamilyLinkMember,
    MedicalHistory,
    Medication,
    MedicationCreate,
    MedicationLog,
    MedicationLogCreate,
    MedicationUpdate,
    MedicationWithStatus,
    NotificationItem,
    Pharmacy,
    PharmacyOrder,
    PharmacyOrderCreate,
    PharmacyOrderStatus,
    Profile,
    UserRole,
)


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def local_today_date() -> str:
    return datetime.now().strftime("%Y-%m-%d")


def local_now_hhmm() -> str:
    return datetime.now().strftime("%H:%M")


def _make_initials(name: str) -> str:
    parts = name.strip().split()
    letters = "".join(part[0].upper() for part in parts[:2] if part)
    return letters or "TP"


def normalize_phone(raw: str) -> str:
    digits = "".join(ch for ch in raw if ch.isdigit())
    if len(digits) == 10:
        return f"+91{digits}"
    if len(digits) > 10 and raw.strip().startswith("+"):
        return f"+{digits}"
    if len(digits) == 12 and digits.startswith("91"):
        return f"+{digits}"
    return f"+{digits}" if digits else raw.strip()


def _hash_otp(phone: str, otp: str) -> str:
    return hashlib.sha256(f"{phone}:{otp}".encode("utf-8")).hexdigest()


class CareCircleStore:
    """Thread-safe enough for single-process FastAPI audit/dev usage."""

    storage_mode = "in_memory"

    def __init__(self) -> None:
        self.reset_seed_data()

    def reset_seed_data(self) -> None:
        now_iso = utc_now_iso()
        now_epoch = time.time()

        self.profiles: dict[str, Profile] = {
            "older_adult": Profile(
                id="older_adult",
                role="older_adult",
                initials="AM",
                name="Asha Mehta",
                role_label="Older Adult",
                subtitle="Ask for help, check medical history & trusted people",
                phone="+91 98201 11223",
            ),
            "family": Profile(
                id="family",
                role="family",
                initials="RM",
                name="Rohan Mehta",
                role_label="Family Member",
                subtitle="Review requests, assign caregivers & get alerts",
                phone="+91 98201 44556",
            ),
            "caregiver": Profile(
                id="caregiver",
                role="caregiver",
                initials="PS",
                name="Priya Sharma",
                role_label="Caregiver",
                subtitle="Accept assigned tasks & mark them finished",
                phone="+91 98201 77889",
            ),
        }

        self.medical_histories: dict[str, MedicalHistory] = {
            "older_adult": MedicalHistory(
                patient_id="older_adult",
                patient_name="Asha Mehta",
                age=72,
                blood_group="O+",
                weight="58 kg",
                primary_doctor="Dr. Arvind Kulkarni",
                clinic_name="City Heart & Medicine Clinic",
                doctor_phone="+91 22 2640 1122",
                allergies=["Penicillin (severe rash)", "Sulfa tablets"],
                conditions=[
                    {
                        "name": "High Blood Pressure",
                        "since": "2018",
                        "note": "Check morning reading before walking.",
                    },
                    {
                        "name": "Type 2 Diabetes",
                        "since": "2020",
                        "note": "Keep glucose biscuits handy while travelling.",
                    },
                    {
                        "name": "Mild Knee Arthritis",
                        "since": "2022",
                        "note": "Needs support getting into auto-rickshaws.",
                    },
                ],
                medicines=[
                    {
                        "name": "Telmisartan 40 mg",
                        "schedule": "Morning · After breakfast",
                        "purpose": "Blood pressure",
                    },
                    {
                        "name": "Metformin 500 mg",
                        "schedule": "Morning & Night · With meals",
                        "purpose": "Blood sugar",
                    },
                    {
                        "name": "Calcium + Vitamin D3",
                        "schedule": "Afternoon · After lunch",
                        "purpose": "Bone & joint support",
                    },
                ],
                recent_visits=[
                    {
                        "date": "14 Nov 2026",
                        "place": "City Hospital — Cardiology",
                        "summary": "Routine check-up. Blood pressure stable. Next review in 6 weeks.",
                    },
                    {
                        "date": "02 Oct 2026",
                        "place": "Dr. Kulkarni's Clinic",
                        "summary": "Blood sugar lab report reviewed (HbA1c 6.8%). Continue current dose.",
                    },
                ],
                updated_at=now_iso,
            )
        }

        self.authorised_people: list[AuthorisedPerson] = [
            AuthorisedPerson(
                id="p1",
                initials="RM",
                name="Rohan Mehta",
                relation="Son",
                role="Primary Family Member",
                phone="+91 98201 44556",
                permissions="Gets all help requests first, can assign caregivers, and receives urgent alerts.",
                primary=True,
            ),
            AuthorisedPerson(
                id="p2",
                initials="NM",
                name="Neha Mehta",
                relation="Daughter",
                role="Family Member (Backup)",
                phone="+91 98201 55667",
                permissions="Gets alerts if Rohan does not respond in time and can view medical summary.",
                primary=False,
            ),
            AuthorisedPerson(
                id="p3",
                initials="PS",
                name="Priya Sharma",
                relation="Home Caregiver",
                role="Authorised Caregiver",
                phone="+91 98201 77889",
                permissions="Can accept help requests, escort you to visits, and mark tasks completed.",
                primary=False,
            ),
            AuthorisedPerson(
                id="p4",
                initials="VK",
                name="Vikram Nair",
                relation="Trusted Neighbour",
                role="Backup Helper",
                phone="+91 98201 99001",
                permissions="Contacted only for urgent escalation if family and caregiver are unreachable.",
                primary=False,
            ),
        ]

        self.requests: list[CareRequest] = [
            CareRequest(
                id="req-101",
                patient_id="older_adult",
                category="Medicines",
                title="Evening medicine pickup from Apollo Pharmacy",
                details="Pick up Metformin 500 mg strip before 7:00 PM.",
                destination="Apollo Pharmacy, Linking Road",
                preferred_time="Today, 6:00 PM",
                urgency="Normal",
                status="accepted",
                assigned_person_id="p3",
                assigned_to="Priya Sharma",
                created_at=now_iso,
                updated_at=now_iso,
                created_epoch=now_epoch - 3600,
                status_note="Priya Sharma accepted this request and will pick it up at 5:45 PM.",
            ),
            CareRequest(
                id="req-102",
                patient_id="older_adult",
                category="Check-in",
                title="Morning walk & blood pressure reading",
                details="Checked BP at home (124/80).",
                destination="Home",
                preferred_time="Today, 8:30 AM",
                urgency="Normal",
                status="completed",
                assigned_person_id="p1",
                assigned_to="Rohan Mehta",
                created_at=now_iso,
                updated_at=now_iso,
                created_epoch=now_epoch - 7200,
                status_note="Confirmed completed by Rohan Mehta.",
            ),
        ]

        self.check_ins: list[CheckIn] = []
        self.notifications: list[NotificationItem] = [
            NotificationItem(
                id="notif-1",
                target_role="older_adult",
                request_id="req-101",
                severity="info",
                title="Medicine pickup accepted",
                message="Priya Sharma accepted your Apollo Pharmacy pickup for 6:00 PM.",
                read=False,
                created_at=now_iso,
            )
        ]

        self.pharmacies: list[Pharmacy] = [
            Pharmacy(
                id="pharm-apollo",
                name="Apollo Pharmacy — Linking Road (Test Partner)",
                area="Linking Road, Bandra West",
                phone="+91 22 2600 1001",
                distance_label="0.8 km away",
                hours_label="8:00 AM – 10:30 PM",
                supports_delivery=True,
                is_test_partner=True,
                available_medicines=[
                    "Telmisartan 40 mg",
                    "Metformin 500 mg",
                    "Calcium + Vitamin D3",
                    "Amlodipine 5 mg",
                    "Pantoprazole 40 mg",
                ],
                created_at=now_iso,
            ),
            Pharmacy(
                id="pharm-medplus",
                name="MedPlus Wellness — Bandra West (Test Partner)",
                area="Pali Hill Road, Bandra West",
                phone="+91 22 2642 2002",
                distance_label="1.3 km away",
                hours_label="Open 24 hours",
                supports_delivery=True,
                is_test_partner=True,
                available_medicines=[
                    "Telmisartan 40 mg",
                    "Metformin 500 mg",
                    "Calcium + Vitamin D3",
                    "Glimepiride 1 mg",
                    "ORS Electrolyte Pack",
                ],
                created_at=now_iso,
            ),
            Pharmacy(
                id="pharm-carefirst",
                name="CareFirst Chemist — Dadar (Test Partner)",
                area="Shivaji Park, Dadar West",
                phone="+91 22 2445 3003",
                distance_label="3.1 km away",
                hours_label="9:00 AM – 9:30 PM",
                supports_delivery=True,
                is_test_partner=True,
                available_medicines=[
                    "Telmisartan 40 mg",
                    "Metformin 500 mg",
                    "Calcium + Vitamin D3",
                    "Paracetamol 500 mg",
                    "Glucose Biscuits & Strips",
                ],
                created_at=now_iso,
            ),
        ]
        self.pharmacy_orders: list[PharmacyOrder] = []
        self.otp_codes: dict[str, dict] = {}
        self.user_sessions: dict[str, dict] = {}
        self.family_codes: dict[str, dict] = {}
        self.family_links: list[FamilyLinkMember] = []

        today = datetime.now().date()
        self.medications: list[Medication] = [
            Medication(
                id="med-telmisartan",
                patient_id="older_adult",
                name="Telmisartan 40 mg",
                dosage="1 tablet (40 mg)",
                frequency="Once daily",
                schedule_time="08:00",
                schedule_label="Morning · After breakfast",
                purpose="Blood pressure",
                instructions="Take with water after breakfast.",
                is_critical=True,
                prescribed_by="Dr. Arvind Kulkarni",
                active=True,
                created_at=now_iso,
                updated_at=now_iso,
            ),
            Medication(
                id="med-metformin",
                patient_id="older_adult",
                name="Metformin 500 mg",
                dosage="1 tablet (500 mg)",
                frequency="Twice daily",
                schedule_time="08:30",
                schedule_label="Morning & Night · With meals",
                purpose="Blood sugar",
                instructions="Take with breakfast and dinner.",
                is_critical=True,
                prescribed_by="Dr. Arvind Kulkarni",
                active=True,
                created_at=now_iso,
                updated_at=now_iso,
            ),
            Medication(
                id="med-calcium-d3",
                patient_id="older_adult",
                name="Calcium + Vitamin D3",
                dosage="1 tablet",
                frequency="Once daily",
                schedule_time="13:30",
                schedule_label="Afternoon · After lunch",
                purpose="Bone strength",
                instructions="Take after lunch.",
                is_critical=False,
                prescribed_by="Dr. Arvind Kulkarni",
                active=True,
                created_at=now_iso,
                updated_at=now_iso,
            ),
            Medication(
                id="med-atorvastatin",
                patient_id="older_adult",
                name="Atorvastatin 10 mg",
                dosage="1 tablet (10 mg)",
                frequency="Once daily",
                schedule_time="21:00",
                schedule_label="Night · Before sleep",
                purpose="Cholesterol",
                instructions="Take after dinner before sleep.",
                is_critical=True,
                prescribed_by="Dr. Arvind Kulkarni",
                active=True,
                created_at=now_iso,
                updated_at=now_iso,
            ),
        ]
        self.medication_logs: list[MedicationLog] = []
        self.appointments: list[Appointment] = [
            Appointment(
                id="appt-1",
                patient_id="older_adult",
                doctor_name="Dr. Arvind Kulkarni",
                specialty="General Medicine & Cardiology",
                clinic_name="City Heart & Medicine Clinic",
                appointment_date=(today + timedelta(days=1)).isoformat(),
                appointment_time="10:30",
                details="Routine blood pressure, HbA1c review, and medication check.",
                status="upcoming",
                reminder_sent=False,
                created_at=now_iso,
                updated_at=now_iso,
            ),
            Appointment(
                id="appt-2",
                patient_id="older_adult",
                doctor_name="Dr. Meera Deshmukh",
                specialty="Orthopaedics",
                clinic_name="Bandra Bone & Joint Care",
                appointment_date=(today + timedelta(days=6)).isoformat(),
                appointment_time="16:00",
                details="Knee arthritis follow-up and physiotherapy review.",
                status="upcoming",
                reminder_sent=False,
                created_at=now_iso,
                updated_at=now_iso,
            ),
            Appointment(
                id="appt-3",
                patient_id="older_adult",
                doctor_name="Dr. Arvind Kulkarni",
                specialty="General Medicine & Cardiology",
                clinic_name="City Heart & Medicine Clinic",
                appointment_date=(today - timedelta(days=18)).isoformat(),
                appointment_time="11:00",
                details="BP stable at 128/80. Continue current Telmisartan and Metformin.",
                status="completed",
                reminder_sent=True,
                created_at=now_iso,
                updated_at=now_iso,
            ),
        ]

    # ---------- Profiles ----------
    def list_profiles(self) -> list[Profile]:
        return list(self.profiles.values())

    def has_profile(self, patient_id: str) -> bool:
        return patient_id in self.profiles

    def get_profile(self, patient_id: str) -> Profile | None:
        return self.profiles.get(patient_id)

    # ---------- Medical History ----------
    def get_medical_history(self, patient_id: str) -> MedicalHistory | None:
        return self.medical_histories.get(patient_id)

    # ---------- Authorised People ----------
    def list_authorised_people(self) -> list[AuthorisedPerson]:
        return list(self.authorised_people)

    def get_authorised_person(self, person_id: str) -> AuthorisedPerson | None:
        return next((p for p in self.authorised_people if p.id == person_id), None)

    def add_authorised_person(self, payload: AuthorisedPersonCreate) -> AuthorisedPerson:
        person = AuthorisedPerson(
            id=f"p-{uuid.uuid4().hex[:8]}",
            initials=_make_initials(payload.name),
            name=payload.name,
            relation=payload.relation,
            role=payload.role,
            phone=payload.phone,
            permissions=payload.permissions,
            primary=False,
        )
        self.authorised_people.append(person)
        return person

    def remove_authorised_person(self, person_id: str) -> AuthorisedPerson | None:
        for idx, person in enumerate(self.authorised_people):
            if person.id == person_id:
                if person.primary:
                    raise ValueError("Primary family member cannot be removed.")
                return self.authorised_people.pop(idx)
        return None

    def get_primary_family(self) -> AuthorisedPerson | None:
        return next((p for p in self.authorised_people if p.primary), None)

    def get_backup_contact(self) -> AuthorisedPerson | None:
        backup = next(
            (p for p in self.authorised_people if "backup" in p.role.lower()),
            None,
        )
        if backup:
            return backup
        return next((p for p in self.authorised_people if not p.primary), None)

    # ---------- Care Requests ----------
    def list_requests(
        self,
        status: str | None = None,
        assigned_to: str | None = None,
    ) -> list[CareRequest]:
        items = list(self.requests)
        if status:
            target = status.strip().lower()
            items = [r for r in items if r.status.lower() == target]
        if assigned_to:
            needle = assigned_to.strip().lower()
            items = [r for r in items if needle in r.assigned_to.lower()]
        return items

    def get_request(self, request_id: str) -> CareRequest | None:
        return next((r for r in self.requests if r.id == request_id), None)

    def create_request(self, payload: CareRequestCreate) -> CareRequest:
        now_iso = utc_now_iso()
        primary = self.get_primary_family()
        primary_name = primary.name if primary else "your family member"

        task = CareRequest(
            id=f"req-{uuid.uuid4().hex[:8]}",
            patient_id=payload.patient_id,
            category=payload.category,
            title=payload.title,
            details=payload.details.strip()
            or f"Requested via The Care Circle ({payload.category}).",
            destination=payload.destination,
            preferred_time=payload.preferred_time,
            urgency=payload.urgency,
            status="pending",
            assigned_person_id=None,
            assigned_to="Not assigned yet",
            created_at=now_iso,
            updated_at=now_iso,
            created_epoch=time.time(),
            status_note=f"Sent to {primary_name}. Waiting for caregiver assignment or reply.",
        )
        self.requests.insert(0, task)

        self.add_notification(
            target_role="family",
            request_id=task.id,
            severity="warning" if payload.urgency == "Urgent" else "info",
            title=f"New {payload.category} request",
            message=f"{payload.title} — {payload.destination} ({payload.preferred_time}).",
        )
        self.add_notification(
            target_role="older_adult",
            request_id=task.id,
            severity="info",
            title="Request sent to family",
            message=f"Your {payload.category.lower()} request was sent to {primary_name}.",
        )
        return task

    def update_request(self, task: CareRequest) -> CareRequest:
        for idx, existing in enumerate(self.requests):
            if existing.id == task.id:
                self.requests[idx] = task
                return task
        return task

    # ---------- Check-ins ----------
    def list_check_ins(self) -> list[CheckIn]:
        return list(self.check_ins)

    def create_check_in(self, payload: CheckInCreate) -> CheckIn:
        patient = self.profiles.get(payload.patient_id)
        patient_name = patient.name if patient else "Asha Mehta"
        default_note = (
            "I am feeling fine today."
            if payload.state == "fine"
            else "I would like someone to check on me."
        )
        record = CheckIn(
            id=f"chk-{uuid.uuid4().hex[:8]}",
            patient_id=payload.patient_id,
            patient_name=patient_name,
            state=payload.state,
            note=payload.note.strip() or default_note,
            created_at=utc_now_iso(),
        )
        self.check_ins.insert(0, record)

        self.add_notification(
            target_role="family",
            request_id=None,
            severity="warning" if payload.state == "need_check" else "success",
            title=(
                f"{patient_name} asked for a check-in"
                if payload.state == "need_check"
                else f"Daily check-in: {patient_name} is fine"
            ),
            message=record.note,
        )
        return record

    # ---------- Notifications ----------
    def list_notifications(
        self,
        role: UserRole | None = None,
        unread_only: bool = False,
    ) -> list[NotificationItem]:
        items = list(self.notifications)
        if role:
            items = [n for n in items if n.target_role == role]
        if unread_only:
            items = [n for n in items if not n.read]
        return items

    def add_notification(
        self,
        target_role: UserRole,
        title: str,
        message: str,
        severity: str = "info",
        request_id: str | None = None,
    ) -> NotificationItem:
        item = NotificationItem(
            id=f"notif-{uuid.uuid4().hex[:8]}",
            target_role=target_role,
            request_id=request_id,
            severity=severity,  # type: ignore[arg-type]
            title=title,
            message=message,
            read=False,
            created_at=utc_now_iso(),
        )
        self.notifications.insert(0, item)
        return item

    def mark_notification_read(self, notification_id: str) -> NotificationItem | None:
        for item in self.notifications:
            if item.id == notification_id:
                item.read = True
                return item
        return None

    def mark_all_notifications_read(self, role: UserRole | None = None) -> int:
        updated = 0
        for item in self.notifications:
            if (role is None or item.target_role == role) and not item.read:
                item.read = True
                updated += 1
        return updated

    # ---------- Test Pharmacies & Orders ----------
    def list_pharmacies(self) -> list[Pharmacy]:
        return list(self.pharmacies)

    def get_pharmacy(self, pharmacy_id: str) -> Pharmacy | None:
        return next((p for p in self.pharmacies if p.id == pharmacy_id), None)

    def list_pharmacy_orders(
        self,
        status: str | None = None,
        patient_id: str | None = None,
    ) -> list[PharmacyOrder]:
        items = list(self.pharmacy_orders)
        if status:
            target = status.strip().lower()
            items = [o for o in items if o.status.lower() == target]
        if patient_id:
            target_patient = patient_id.strip()
            items = [o for o in items if o.patient_id == target_patient]
        return items

    def get_pharmacy_order(self, order_id: str) -> PharmacyOrder | None:
        return next((o for o in self.pharmacy_orders if o.id == order_id), None)

    def create_pharmacy_order(
        self,
        payload: PharmacyOrderCreate,
        pharmacy: Pharmacy,
    ) -> PharmacyOrder:
        now_iso = utc_now_iso()
        fulfillment_label = (
            "home delivery" if payload.fulfillment == "delivery" else "caregiver pickup"
        )
        status_note = (
            f"Test order sent to {pharmacy.name} for {fulfillment_label}. "
            "Demo only — no real medicines ordered."
        )
        order = PharmacyOrder(
            id=f"pord-{uuid.uuid4().hex[:8]}",
            patient_id=payload.patient_id,
            pharmacy_id=pharmacy.id,
            pharmacy_name=pharmacy.name,
            medicines=payload.medicines,
            fulfillment=payload.fulfillment,
            status="sent",
            notes=payload.notes.strip(),
            is_test_order=True,
            status_note=status_note,
            created_at=now_iso,
            updated_at=now_iso,
        )
        self.pharmacy_orders.insert(0, order)

        medicines_summary = ", ".join(payload.medicines)
        self.add_notification(
            target_role="older_adult",
            request_id=None,
            severity="info",
            title="Test pharmacy order sent",
            message=(
                f"Test order for {medicines_summary} sent to {pharmacy.name} "
                f"({fulfillment_label}). Demo only — no real medicines ordered."
            ),
        )
        self.add_notification(
            target_role="family",
            request_id=None,
            severity="info",
            title="New test pharmacy order",
            message=(
                f"Test order ({fulfillment_label}) sent to {pharmacy.name}: "
                f"{medicines_summary}. Demo only — no real medicines ordered."
            ),
        )
        return order

    def update_pharmacy_order_status(
        self,
        order_id: str,
        new_status: PharmacyOrderStatus,
        note: str | None = None,
    ) -> PharmacyOrder | None:
        order = self.get_pharmacy_order(order_id)
        if not order:
            return None
        allowed = PHARMACY_ORDER_TRANSITIONS.get(order.status, set())
        if new_status not in allowed:
            raise ValueError(
                f"Invalid status transition from '{order.status}' to '{new_status}'."
            )

        cleaned_note = note.strip() if note else ""
        status_note = cleaned_note or (
            f"Test order status updated to '{new_status}' at {order.pharmacy_name}. "
            "Demo only — no real medicines ordered."
        )
        order.status = new_status
        order.status_note = status_note
        order.updated_at = utc_now_iso()

        severity = (
            "success"
            if new_status in ("ready", "delivered")
            else "warning"
            if new_status == "cancelled"
            else "info"
        )
        self.add_notification(
            target_role="older_adult",
            request_id=None,
            severity=severity,
            title=f"Test pharmacy order {new_status}",
            message=f"{order.pharmacy_name}: {status_note}",
        )
        self.add_notification(
            target_role="family",
            request_id=None,
            severity=severity,
            title=f"Test pharmacy order {new_status}",
            message=f"{order.pharmacy_name}: {status_note}",
        )
        return order

    # ---------- Phase 2: Medications & Logs ----------
    def list_medications(
        self,
        patient_id: str = "older_adult",
        log_date: str | None = None,
    ) -> list[MedicationWithStatus]:
        target_date = log_date or local_today_date()
        meds = [
            m for m in self.medications if m.patient_id == patient_id and m.active
        ]
        meds.sort(key=lambda m: m.schedule_time)
        logs_by_med = {
            log.medication_id: log
            for log in self.medication_logs
            if log.patient_id == patient_id and log.log_date == target_date
        }
        result: list[MedicationWithStatus] = []
        for med in meds:
            log = logs_by_med.get(med.id)
            result.append(
                MedicationWithStatus(
                    **med.model_dump(),
                    today_status=log.status if log else "pending",
                    today_log_id=log.id if log else None,
                    taken_at=log.taken_at if log else None,
                )
            )
        return result

    def get_medication(self, med_id: str) -> Medication | None:
        return next((m for m in self.medications if m.id == med_id), None)

    def create_medication(self, payload: MedicationCreate) -> Medication:
        now = utc_now_iso()
        med = Medication(
            id=f"med-{uuid.uuid4().hex[:8]}",
            patient_id=payload.patient_id,
            name=payload.name,
            dosage=payload.dosage,
            frequency=payload.frequency,
            schedule_time=payload.schedule_time,
            schedule_label=payload.schedule_label,
            purpose=payload.purpose.strip(),
            instructions=payload.instructions.strip(),
            is_critical=payload.is_critical,
            prescribed_by=payload.prescribed_by.strip(),
            active=True,
            created_at=now,
            updated_at=now,
        )
        self.medications.append(med)
        return med

    def update_medication(self, med_id: str, payload: MedicationUpdate) -> Medication | None:
        med = self.get_medication(med_id)
        if not med:
            return None
        updates = payload.model_dump(exclude_none=True)
        for key, value in updates.items():
            setattr(med, key, value.strip() if isinstance(value, str) else value)
        med.updated_at = utc_now_iso()
        return med

    def delete_medication(self, med_id: str) -> Medication | None:
        med = self.get_medication(med_id)
        if not med:
            return None
        self.medications = [m for m in self.medications if m.id != med_id]
        self.medication_logs = [l for l in self.medication_logs if l.medication_id != med_id]
        return med

    def log_medication(self, med_id: str, payload: MedicationLogCreate) -> MedicationLog | None:
        med = self.get_medication(med_id)
        if not med:
            return None
        target_date = payload.log_date or local_today_date()
        now = utc_now_iso()

        existing = next(
            (
                l
                for l in self.medication_logs
                if l.medication_id == med_id and l.log_date == target_date
            ),
            None,
        )
        if existing:
            existing.status = payload.status
            existing.taken_at = now if payload.status == "taken" else None
            existing.confirmed_by = payload.confirmed_by
            existing.note = payload.note.strip()
            return existing

        log = MedicationLog(
            id=f"medlog-{uuid.uuid4().hex[:8]}",
            medication_id=med.id,
            patient_id=med.patient_id,
            log_date=target_date,
            status=payload.status,
            taken_at=now if payload.status == "taken" else None,
            confirmed_by=payload.confirmed_by,
            note=payload.note.strip(),
            caregiver_notified=False,
            created_at=now,
        )
        self.medication_logs.insert(0, log)
        return log

    def list_medication_logs(
        self,
        patient_id: str = "older_adult",
        log_date: str | None = None,
    ) -> list[MedicationLog]:
        items = [l for l in self.medication_logs if l.patient_id == patient_id]
        if log_date:
            items = [l for l in items if l.log_date == log_date]
        return items

    def check_missed_medications(self, patient_id: str = "older_adult") -> list[MedicationLog]:
        today_str = local_today_date()
        now_hhmm = local_now_hhmm()
        meds = self.list_medications(patient_id=patient_id, log_date=today_str)
        newly_missed: list[MedicationLog] = []

        for med in meds:
            if not med.is_critical:
                continue
            if med.today_status != "pending":
                continue
            if med.schedule_time <= now_hhmm:
                log = MedicationLog(
                    id=f"medlog-{uuid.uuid4().hex[:8]}",
                    medication_id=med.id,
                    patient_id=patient_id,
                    log_date=today_str,
                    status="missed",
                    taken_at=None,
                    confirmed_by="System Reminder",
                    note=f"Missed {med.schedule_time} scheduled dose.",
                    caregiver_notified=True,
                    created_at=utc_now_iso(),
                )
                self.medication_logs.insert(0, log)
                newly_missed.append(log)

                msg = f"{med.name} ({med.dosage}) scheduled at {med.schedule_time} has not been confirmed as taken."
                self.add_notification(
                    target_role="caregiver",
                    request_id=None,
                    severity="urgent",
                    title=f"Missed critical medicine: {med.name}",
                    message=msg,
                )
                self.add_notification(
                    target_role="family",
                    request_id=None,
                    severity="urgent",
                    title=f"Missed critical medicine: {med.name}",
                    message=msg,
                )
        return newly_missed

    # ---------- Phase 2: Appointments ----------
    def list_appointments(self, patient_id: str = "older_adult") -> list[Appointment]:
        items = [a for a in self.appointments if a.patient_id == patient_id]
        items.sort(key=lambda a: (a.appointment_date, a.appointment_time))
        return items

    def get_appointment(self, appointment_id: str) -> Appointment | None:
        return next((a for a in self.appointments if a.id == appointment_id), None)

    def create_appointment(self, payload: AppointmentCreate) -> Appointment:
        now = utc_now_iso()
        appt = Appointment(
            id=f"appt-{uuid.uuid4().hex[:8]}",
            patient_id=payload.patient_id,
            doctor_name=payload.doctor_name,
            specialty=payload.specialty.strip(),
            clinic_name=payload.clinic_name.strip(),
            appointment_date=payload.appointment_date,
            appointment_time=payload.appointment_time,
            details=payload.details.strip(),
            status="upcoming",
            reminder_sent=False,
            created_at=now,
            updated_at=now,
        )
        self.appointments.append(appt)
        self.add_notification(
            target_role="family",
            request_id=None,
            severity="info",
            title="New doctor appointment added",
            message=f"{appt.doctor_name} on {appt.appointment_date} at {appt.appointment_time}.",
        )
        return appt

    def update_appointment(
        self,
        appointment_id: str,
        payload: AppointmentUpdate,
    ) -> Appointment | None:
        appt = self.get_appointment(appointment_id)
        if not appt:
            return None
        updates = payload.model_dump(exclude_none=True)
        for key, value in updates.items():
            setattr(appt, key, value.strip() if isinstance(value, str) else value)
        appt.updated_at = utc_now_iso()
        return appt

    def delete_appointment(self, appointment_id: str) -> Appointment | None:
        appt = self.get_appointment(appointment_id)
        if not appt:
            return None
        self.appointments = [a for a in self.appointments if a.id != appointment_id]
        return appt

    def check_appointment_reminders(self, patient_id: str = "older_adult") -> list[Appointment]:
        today = datetime.now().date()
        tomorrow_str = (today + timedelta(days=1)).isoformat()
        today_str = today.isoformat()
        reminded: list[Appointment] = []

        for appt in self.appointments:
            if appt.patient_id != patient_id or appt.status != "upcoming" or appt.reminder_sent:
                continue
            if appt.appointment_date in (today_str, tomorrow_str):
                appt.reminder_sent = True
                appt.updated_at = utc_now_iso()
                reminded.append(appt)
                when_label = "today" if appt.appointment_date == today_str else "tomorrow"
                msg = f"Appointment with {appt.doctor_name} {when_label} ({appt.appointment_date}) at {appt.appointment_time}."
                for role in ("older_adult", "family", "caregiver"):
                    self.add_notification(
                        target_role=role,  # type: ignore[arg-type]
                        request_id=None,
                        severity="warning",
                        title="Upcoming doctor appointment",
                        message=msg,
                    )
        return reminded

    # ---------- Phone + OTP Authentication ----------
    def get_profile_by_phone(self, phone: str) -> Profile | None:
        target = normalize_phone(phone)
        return next(
            (p for p in self.profiles.values() if normalize_phone(p.phone) == target),
            None,
        )

    def register_profile(
        self,
        phone: str,
        name: str,
        role: UserRole = "older_adult",
        age: int | None = None,
        blood_group: str | None = None,
    ) -> Profile:
        norm_phone = normalize_phone(phone)
        if self.get_profile_by_phone(norm_phone):
            raise ValueError("Phone number is already registered.")
        user_id = f"user-{uuid.uuid4().hex[:8]}"
        role_labels = {
            "older_adult": "Older Adult",
            "family": "Family Member",
            "caregiver": "Caregiver",
        }
        subtitles = {
            "older_adult": "Manage medicines, appointments & talk to Care Circle",
            "family": "Coordinate care, medications & appointments",
            "caregiver": "Track assigned tasks, medicines & alerts",
        }
        profile = Profile(
            id=user_id,
            role=role,
            initials=_make_initials(name),
            name=name.strip(),
            role_label=role_labels[role],
            subtitle=subtitles[role],
            phone=norm_phone,
        )
        self.profiles[user_id] = profile
        if role == "older_adult":
            self.medical_histories[user_id] = MedicalHistory(
                patient_id=user_id,
                patient_name=profile.name,
                age=age or 65,
                blood_group=(blood_group or "Not specified").strip(),
                weight="Not specified",
                primary_doctor="Not assigned yet",
                clinic_name="Not specified",
                doctor_phone="",
                allergies=[],
                conditions=[],
                medicines=[],
                recent_visits=[],
                updated_at=utc_now_iso(),
            )
        return profile

    def create_otp(self, phone: str, mode: str) -> tuple[str, str]:
        norm_phone = normalize_phone(phone)
        raw_otp = f"{secrets.randbelow(1000000):06d}"
        self.otp_codes[norm_phone] = {
            "otp_hash": _hash_otp(norm_phone, raw_otp),
            "mode": mode,
            "expires_at": time.time() + 300,
            "attempts": 0,
        }
        return norm_phone, raw_otp

    def verify_otp(self, phone: str, otp: str, mode: str) -> str:
        norm_phone = normalize_phone(phone)
        record = self.otp_codes.get(norm_phone)
        if not record or record["mode"] != mode:
            raise ValueError("No active OTP found for this phone number. Please request a new OTP.")
        if time.time() > record["expires_at"]:
            self.otp_codes.pop(norm_phone, None)
            raise ValueError("OTP has expired. Please request a new OTP.")
        if record["attempts"] >= 5:
            self.otp_codes.pop(norm_phone, None)
            raise ValueError("Too many invalid OTP attempts. Please request a new OTP.")
        if record["otp_hash"] != _hash_otp(norm_phone, otp.strip()):
            record["attempts"] += 1
            raise ValueError("Invalid OTP code. Please check and try again.")
        self.otp_codes.pop(norm_phone, None)
        return norm_phone

    def create_session(self, user_id: str) -> str:
        token = secrets.token_urlsafe(32)
        self.user_sessions[token] = {
            "user_id": user_id,
            "expires_at": time.time() + 86400 * 7,
        }
        return token

    def get_session_user(self, token: str) -> Profile | None:
        session = self.user_sessions.get(token)
        if not session or time.time() > session["expires_at"]:
            self.user_sessions.pop(token, None)
            return None
        return self.profiles.get(session["user_id"])

    def delete_session(self, token: str) -> None:
        self.user_sessions.pop(token, None)

    # ---------- Family Pairing Codes ----------
    @staticmethod
    def _generate_pair_code() -> str:
        alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
        return "".join(secrets.choice(alphabet) for _ in range(6))

    def get_or_create_family_code(self, patient_id: str) -> FamilyCodeResult:
        existing = self.family_codes.get(patient_id)
        if existing:
            return FamilyCodeResult(**existing)
        return self.regenerate_family_code(patient_id)

    def regenerate_family_code(self, patient_id: str) -> FamilyCodeResult:
        used = {v["code"] for v in self.family_codes.values()}
        code = self._generate_pair_code()
        while code in used:
            code = self._generate_pair_code()
        now = utc_now_iso()
        rec = {"patient_id": patient_id, "code": code, "updated_at": now}
        self.family_codes[patient_id] = rec
        return FamilyCodeResult(**rec)

    def connect_with_family_code(self, code: str, member: Profile) -> FamilyLinkMember:
        norm = code.strip().upper().replace("-", "").replace(" ", "")
        patient_id = next(
            (pid for pid, rec in self.family_codes.items() if rec["code"] == norm),
            None,
        )
        if not patient_id:
            raise ValueError("Invalid family connect code. Please ask the senior citizen to check their code.")
        existing = next(
            (l for l in self.family_links if l.patient_id == patient_id and l.member_user_id == member.id),
            None,
        )
        if existing:
            return existing
        patient = self.profiles.get(patient_id)
        role_val = "family" if member.role == "family" else "caregiver"
        link = FamilyLinkMember(
            id=f"link-{uuid.uuid4().hex[:8]}",
            patient_id=patient_id,
            patient_name=patient.name if patient else patient_id,
            member_user_id=member.id,
            member_name=member.name,
            member_role=role_val,  # type: ignore[arg-type]
            member_phone=member.phone or "",
            created_at=utc_now_iso(),
        )
        self.family_links.append(link)
        return link

    def list_linked_seniors(self, member_user_id: str) -> list[FamilyLinkMember]:
        return [l for l in self.family_links if l.member_user_id == member_user_id]

    def list_linked_members(self, patient_id: str) -> list[FamilyLinkMember]:
        return [l for l in self.family_links if l.patient_id == patient_id]


if config.SUPABASE_ENABLED:
    from .supabase_store import SupabaseStore

    store: CareCircleStore | SupabaseStore = SupabaseStore(
        config.SUPABASE_URL,
        config.SUPABASE_SERVICE_ROLE_KEY,
    )
else:
    store = CareCircleStore()
