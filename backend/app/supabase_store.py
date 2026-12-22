"""
Supabase Postgres repository powered by PostgREST over httpx (zero extra deps).

Uses SUPABASE_SERVICE_ROLE_KEY strictly on the server side so RLS stays locked
down and sensitive medical data is never exposed to public client keys.
"""

from datetime import datetime, timedelta, timezone
import hashlib
import secrets
import threading
import uuid
from typing import Any

import httpx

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


def _iso_to_epoch(value: str) -> float:
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    return parsed.timestamp()


def _make_initials(name: str) -> str:
    parts = name.strip().split()
    return "".join(part[0].upper() for part in parts[:2] if part) or "TP"


def _normalize_phone(raw: str) -> str:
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


def _row_to_request(row: dict[str, Any]) -> CareRequest:
    created_at = str(row["created_at"])
    return CareRequest(
        id=row["id"],
        patient_id=row["patient_id"],
        category=row["category"],
        title=row["title"],
        details=row.get("details") or "",
        destination=row["destination"],
        preferred_time=row["preferred_time"],
        urgency=row["urgency"],
        status=row["status"],
        assigned_person_id=row.get("assigned_person_id"),
        assigned_to=row.get("assigned_to") or "Not assigned yet",
        created_at=created_at,
        updated_at=str(row["updated_at"]),
        created_epoch=_iso_to_epoch(created_at),
        escalated_to=row.get("escalated_to"),
        status_note=row.get("status_note") or "",
    )


def _row_to_pharmacy(row: dict[str, Any]) -> Pharmacy:
    return Pharmacy(
        id=row["id"],
        name=row["name"],
        area=row["area"],
        phone=row["phone"],
        distance_label=row["distance_label"],
        hours_label=row["hours_label"],
        supports_delivery=bool(row.get("supports_delivery", True)),
        is_test_partner=bool(row.get("is_test_partner", True)),
        available_medicines=list(row.get("available_medicines") or []),
        created_at=str(row["created_at"]) if row.get("created_at") is not None else None,
    )


def _row_to_pharmacy_order(row: dict[str, Any]) -> PharmacyOrder:
    return PharmacyOrder(
        id=row["id"],
        patient_id=row["patient_id"],
        pharmacy_id=row["pharmacy_id"],
        pharmacy_name=row["pharmacy_name"],
        medicines=list(row.get("medicines") or []),
        fulfillment=row["fulfillment"],
        status=row["status"],
        notes=row.get("notes") or "",
        is_test_order=bool(row.get("is_test_order", True)),
        status_note=row.get("status_note") or "",
        created_at=str(row["created_at"]),
        updated_at=str(row["updated_at"]),
    )


class SupabaseStore:
    """Drop-in replacement for CareCircleStore backed by Supabase Postgres."""

    storage_mode = "supabase"

    def __init__(self, url: str, service_role_key: str) -> None:
        self.base_url = f"{url.rstrip('/')}/rest/v1"
        headers = {
            "apikey": service_role_key,
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        }
        # New opaque sb_secret_ keys belong only in apikey; legacy JWT keys also use Bearer.
        if not service_role_key.startswith("sb_"):
            headers["Authorization"] = f"Bearer {service_role_key}"
        self.headers = headers
        self._fallback_mem: Any = None
        self.pending_migrations: set[str] = set()
        self._thread_local = threading.local()
        self._session_cache: dict[str, tuple[float, Profile]] = {}
        self._session_cache_lock = threading.Lock()
        self._session_cache_ttl = 30.0

    def _get_client(self) -> httpx.Client:
        client = getattr(self._thread_local, "client", None)
        if client is None or client.is_closed:
            client = httpx.Client(
                timeout=15.0,
                limits=httpx.Limits(max_keepalive_connections=12, max_connections=20),
            )
            self._thread_local.client = client
        return client

    def _get_fallback_mem(self) -> Any:
        if self._fallback_mem is None:
            from .store import CareCircleStore

            self._fallback_mem = CareCircleStore()
        return self._fallback_mem

    def _is_missing_table_error(self, exc: httpx.HTTPStatusError) -> bool:
        return exc.response.status_code == 404

    def _request(
        self,
        method: str,
        table: str,
        params: dict[str, str] | None = None,
        json_body: dict[str, Any] | list[dict[str, Any]] | None = None,
    ) -> Any:
        client = self._get_client()
        response = client.request(
            method,
            f"{self.base_url}/{table}",
            headers=self.headers,
            params=params,
            json=json_body,
        )
        response.raise_for_status()
        if not response.content:
            return None
        return response.json()

    # ---------- Profiles ----------
    def list_profiles(self) -> list[Profile]:
        rows = self._request("GET", "profiles", params={"order": "id.asc"})
        return [
            Profile(
                id=r["id"],
                role=r["role"],
                initials=r["initials"],
                name=r["name"],
                role_label=r["role_label"],
                subtitle=r["subtitle"],
                phone=r["phone"],
            )
            for r in rows
        ]

    def has_profile(self, patient_id: str) -> bool:
        rows = self._request(
            "GET",
            "profiles",
            params={"id": f"eq.{patient_id}", "select": "id"},
        )
        return len(rows) > 0

    def get_profile(self, patient_id: str) -> Profile | None:
        rows = self._request("GET", "profiles", params={"id": f"eq.{patient_id}"})
        if not rows:
            return None
        r = rows[0]
        return Profile(
            id=r["id"],
            role=r["role"],
            initials=r["initials"],
            name=r["name"],
            role_label=r["role_label"],
            subtitle=r["subtitle"],
            phone=r["phone"],
        )

    # ---------- Medical History ----------
    def get_medical_history(self, patient_id: str) -> MedicalHistory | None:
        rows = self._request(
            "GET",
            "medical_histories",
            params={"patient_id": f"eq.{patient_id}"},
        )
        if not rows:
            return None
        r = rows[0]
        return MedicalHistory(
            patient_id=r["patient_id"],
            patient_name=r["patient_name"],
            age=r["age"],
            blood_group=r["blood_group"],
            weight=r["weight"],
            primary_doctor=r["primary_doctor"],
            clinic_name=r["clinic_name"],
            doctor_phone=r["doctor_phone"],
            allergies=r["allergies"] or [],
            conditions=r["conditions"] or [],
            medicines=r["medicines"] or [],
            recent_visits=r["recent_visits"] or [],
            updated_at=str(r["updated_at"]),
        )

    # ---------- Authorised People ----------
    def list_authorised_people(self) -> list[AuthorisedPerson]:
        rows = self._request(
            "GET",
            "authorised_people",
            params={"order": "created_at.asc"},
        )
        people = [
            AuthorisedPerson(
                id=r["id"],
                initials=r["initials"],
                name=r["name"],
                relation=r["relation"],
                role=r["role"],
                phone=r["phone"],
                permissions=r["permissions"],
                primary=bool(r.get("primary")),
            )
            for r in rows
        ]
        return sorted(people, key=lambda p: not p.primary)

    def get_authorised_person(self, person_id: str) -> AuthorisedPerson | None:
        rows = self._request(
            "GET",
            "authorised_people",
            params={"id": f"eq.{person_id}"},
        )
        if not rows:
            return None
        r = rows[0]
        return AuthorisedPerson(
            id=r["id"],
            initials=r["initials"],
            name=r["name"],
            relation=r["relation"],
            role=r["role"],
            phone=r["phone"],
            permissions=r["permissions"],
            primary=bool(r.get("primary")),
        )

    def add_authorised_person(self, payload: AuthorisedPersonCreate) -> AuthorisedPerson:
        row = {
            "id": f"p-{uuid.uuid4().hex[:8]}",
            "initials": _make_initials(payload.name),
            "name": payload.name,
            "relation": payload.relation,
            "role": payload.role,
            "phone": payload.phone,
            "permissions": payload.permissions,
            "primary": False,
        }
        created = self._request("POST", "authorised_people", json_body=row)[0]
        return AuthorisedPerson(
            id=created["id"],
            initials=created["initials"],
            name=created["name"],
            relation=created["relation"],
            role=created["role"],
            phone=created["phone"],
            permissions=created["permissions"],
            primary=bool(created.get("primary")),
        )

    def remove_authorised_person(self, person_id: str) -> AuthorisedPerson | None:
        existing = self.get_authorised_person(person_id)
        if not existing:
            return None
        if existing.primary:
            raise ValueError("Primary family member cannot be removed.")
        self._request(
            "DELETE",
            "authorised_people",
            params={"id": f"eq.{person_id}"},
        )
        return existing

    def get_primary_family(self) -> AuthorisedPerson | None:
        people = self.list_authorised_people()
        return next((p for p in people if p.primary), None)

    def get_backup_contact(self) -> AuthorisedPerson | None:
        people = self.list_authorised_people()
        backup = next((p for p in people if "backup" in p.role.lower()), None)
        if backup:
            return backup
        return next((p for p in people if not p.primary), None)

    # ---------- Care Requests ----------
    def list_requests(
        self,
        status: str | None = None,
        assigned_to: str | None = None,
    ) -> list[CareRequest]:
        params: dict[str, str] = {"order": "created_at.desc"}
        if status:
            params["status"] = f"eq.{status.strip().lower()}"
        if assigned_to:
            params["assigned_to"] = f"ilike.*{assigned_to.strip()}*"
        rows = self._request("GET", "care_requests", params=params)
        return [_row_to_request(r) for r in rows]

    def get_request(self, request_id: str) -> CareRequest | None:
        rows = self._request("GET", "care_requests", params={"id": f"eq.{request_id}"})
        if not rows:
            return None
        return _row_to_request(rows[0])

    def create_request(self, payload: CareRequestCreate) -> CareRequest:
        now_iso = utc_now_iso()
        primary = self.get_primary_family()
        primary_name = primary.name if primary else "your family member"

        row = {
            "id": f"req-{uuid.uuid4().hex[:8]}",
            "patient_id": payload.patient_id,
            "category": payload.category,
            "title": payload.title,
            "details": payload.details.strip()
            or f"Requested via The Care Circle ({payload.category}).",
            "destination": payload.destination,
            "preferred_time": payload.preferred_time,
            "urgency": payload.urgency,
            "status": "pending",
            "assigned_person_id": None,
            "assigned_to": "Not assigned yet",
            "status_note": f"Sent to {primary_name}. Waiting for caregiver assignment or reply.",
            "created_at": now_iso,
            "updated_at": now_iso,
        }
        created = self._request("POST", "care_requests", json_body=row)[0]
        task = _row_to_request(created)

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
        patch = {
            "status": task.status,
            "assigned_person_id": task.assigned_person_id,
            "assigned_to": task.assigned_to,
            "escalated_to": task.escalated_to,
            "status_note": task.status_note,
            "updated_at": utc_now_iso(),
        }
        rows = self._request(
            "PATCH",
            "care_requests",
            params={"id": f"eq.{task.id}"},
            json_body=patch,
        )
        return _row_to_request(rows[0])

    # ---------- Check-ins ----------
    def list_check_ins(self) -> list[CheckIn]:
        rows = self._request("GET", "check_ins", params={"order": "created_at.desc"})
        return [
            CheckIn(
                id=r["id"],
                patient_id=r["patient_id"],
                patient_name=r["patient_name"],
                state=r["state"],
                note=r["note"],
                created_at=str(r["created_at"]),
            )
            for r in rows
        ]

    def create_check_in(self, payload: CheckInCreate) -> CheckIn:
        patient = self.get_profile(payload.patient_id)
        patient_name = patient.name if patient else "Asha Mehta"
        default_note = (
            "I am feeling fine today."
            if payload.state == "fine"
            else "I would like someone to check on me."
        )
        row = {
            "id": f"chk-{uuid.uuid4().hex[:8]}",
            "patient_id": payload.patient_id,
            "patient_name": patient_name,
            "state": payload.state,
            "note": payload.note.strip() or default_note,
            "created_at": utc_now_iso(),
        }
        created = self._request("POST", "check_ins", json_body=row)[0]

        self.add_notification(
            target_role="family",
            request_id=None,
            severity="warning" if payload.state == "need_check" else "success",
            title=(
                f"{patient_name} asked for a check-in"
                if payload.state == "need_check"
                else f"Daily check-in: {patient_name} is fine"
            ),
            message=row["note"],
        )
        return CheckIn(
            id=created["id"],
            patient_id=created["patient_id"],
            patient_name=created["patient_name"],
            state=created["state"],
            note=created["note"],
            created_at=str(created["created_at"]),
        )

    # ---------- Notifications ----------
    def list_notifications(
        self,
        role: UserRole | None = None,
        unread_only: bool = False,
    ) -> list[NotificationItem]:
        params: dict[str, str] = {"order": "created_at.desc"}
        if role:
            params["target_role"] = f"eq.{role}"
        if unread_only:
            params["read"] = "eq.false"
        rows = self._request("GET", "notifications", params=params)
        return [
            NotificationItem(
                id=r["id"],
                target_role=r["target_role"],
                request_id=r.get("request_id"),
                severity=r["severity"],
                title=r["title"],
                message=r["message"],
                read=bool(r["read"]),
                created_at=str(r["created_at"]),
            )
            for r in rows
        ]

    def add_notification(
        self,
        target_role: UserRole,
        title: str,
        message: str,
        severity: str = "info",
        request_id: str | None = None,
    ) -> NotificationItem:
        row = {
            "id": f"notif-{uuid.uuid4().hex[:8]}",
            "target_role": target_role,
            "request_id": request_id,
            "severity": severity,
            "title": title,
            "message": message,
            "read": False,
            "created_at": utc_now_iso(),
        }
        created = self._request("POST", "notifications", json_body=row)[0]
        return NotificationItem(
            id=created["id"],
            target_role=created["target_role"],
            request_id=created.get("request_id"),
            severity=created["severity"],
            title=created["title"],
            message=created["message"],
            read=bool(created["read"]),
            created_at=str(created["created_at"]),
        )

    def mark_notification_read(self, notification_id: str) -> NotificationItem | None:
        rows = self._request(
            "PATCH",
            "notifications",
            params={"id": f"eq.{notification_id}"},
            json_body={"read": True},
        )
        if not rows:
            return None
        r = rows[0]
        return NotificationItem(
            id=r["id"],
            target_role=r["target_role"],
            request_id=r.get("request_id"),
            severity=r["severity"],
            title=r["title"],
            message=r["message"],
            read=bool(r["read"]),
            created_at=str(r["created_at"]),
        )

    def mark_all_notifications_read(self, role: UserRole | None = None) -> int:
        params: dict[str, str] = {"read": "eq.false"}
        if role is not None:
            params["target_role"] = f"eq.{role}"
        rows = self._request(
            "PATCH",
            "notifications",
            params=params,
            json_body={"read": True},
        )
        return len(rows) if isinstance(rows, list) else 0

    def reset_seed_data(self) -> None:
        raise NotImplementedError("Reset demo data is disabled when connected to Supabase.")

    # ---------- Test Pharmacies & Orders ----------
    def list_pharmacies(self) -> list[Pharmacy]:
        rows = self._request("GET", "pharmacies", params={"order": "id.asc"})
        return [_row_to_pharmacy(r) for r in rows]

    def get_pharmacy(self, pharmacy_id: str) -> Pharmacy | None:
        rows = self._request("GET", "pharmacies", params={"id": f"eq.{pharmacy_id}"})
        if not rows:
            return None
        return _row_to_pharmacy(rows[0])

    def list_pharmacy_orders(
        self,
        status: str | None = None,
        patient_id: str | None = None,
    ) -> list[PharmacyOrder]:
        params: dict[str, str] = {"order": "created_at.desc"}
        if status:
            params["status"] = f"eq.{status.strip().lower()}"
        if patient_id:
            params["patient_id"] = f"eq.{patient_id.strip()}"
        rows = self._request("GET", "pharmacy_orders", params=params)
        return [_row_to_pharmacy_order(r) for r in rows]

    def get_pharmacy_order(self, order_id: str) -> PharmacyOrder | None:
        rows = self._request("GET", "pharmacy_orders", params={"id": f"eq.{order_id}"})
        if not rows:
            return None
        return _row_to_pharmacy_order(rows[0])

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
        row = {
            "id": f"pord-{uuid.uuid4().hex[:8]}",
            "patient_id": payload.patient_id,
            "pharmacy_id": pharmacy.id,
            "pharmacy_name": pharmacy.name,
            "medicines": payload.medicines,
            "fulfillment": payload.fulfillment,
            "status": "sent",
            "notes": payload.notes.strip(),
            "is_test_order": True,
            "status_note": status_note,
            "created_at": now_iso,
            "updated_at": now_iso,
        }
        created = self._request("POST", "pharmacy_orders", json_body=row)[0]
        order = _row_to_pharmacy_order(created)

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
        patch = {
            "status": new_status,
            "status_note": status_note,
            "updated_at": utc_now_iso(),
        }
        rows = self._request(
            "PATCH",
            "pharmacy_orders",
            params={"id": f"eq.{order_id}"},
            json_body=patch,
        )
        updated = _row_to_pharmacy_order(rows[0])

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
            message=f"{updated.pharmacy_name}: {status_note}",
        )
        self.add_notification(
            target_role="family",
            request_id=None,
            severity=severity,
            title=f"Test pharmacy order {new_status}",
            message=f"{updated.pharmacy_name}: {status_note}",
        )
        return updated

    # ---------- Phase 2: Medications & Logs (with graceful migration fallback) ----------
    def list_medications(
        self,
        patient_id: str = "older_adult",
        log_date: str | None = None,
    ) -> list[MedicationWithStatus]:
        target_date = log_date or datetime.now().strftime("%Y-%m-%d")
        try:
            med_rows = self._request(
                "GET",
                "medications",
                params={"patient_id": f"eq.{patient_id}", "active": "eq.true", "order": "schedule_time.asc"},
            )
            log_rows = self._request(
                "GET",
                "medication_logs",
                params={"patient_id": f"eq.{patient_id}", "log_date": f"eq.{target_date}"},
            )
            self.pending_migrations.discard("medications")
        except httpx.HTTPStatusError as exc:
            if self._is_missing_table_error(exc):
                self.pending_migrations.add("medications")
                return self._get_fallback_mem().list_medications(patient_id=patient_id, log_date=log_date)
            raise

        logs_by_med = {r["medication_id"]: r for r in log_rows}
        result: list[MedicationWithStatus] = []
        for r in med_rows:
            log = logs_by_med.get(r["id"])
            result.append(
                MedicationWithStatus(
                    id=r["id"],
                    patient_id=r["patient_id"],
                    name=r["name"],
                    dosage=r["dosage"],
                    frequency=r["frequency"],
                    schedule_time=r["schedule_time"],
                    schedule_label=r["schedule_label"],
                    purpose=r.get("purpose") or "",
                    instructions=r.get("instructions") or "",
                    is_critical=bool(r.get("is_critical", True)),
                    prescribed_by=r.get("prescribed_by") or "",
                    active=bool(r.get("active", True)),
                    created_at=str(r["created_at"]),
                    updated_at=str(r["updated_at"]),
                    today_status=log["status"] if log else "pending",
                    today_log_id=log["id"] if log else None,
                    taken_at=str(log["taken_at"]) if log and log.get("taken_at") else None,
                )
            )
        return result

    def get_medication(self, med_id: str) -> Medication | None:
        try:
            rows = self._request("GET", "medications", params={"id": f"eq.{med_id}"})
        except httpx.HTTPStatusError as exc:
            if self._is_missing_table_error(exc):
                self.pending_migrations.add("medications")
                return self._get_fallback_mem().get_medication(med_id)
            raise
        if not rows:
            return None
        r = rows[0]
        return Medication(
            id=r["id"],
            patient_id=r["patient_id"],
            name=r["name"],
            dosage=r["dosage"],
            frequency=r["frequency"],
            schedule_time=r["schedule_time"],
            schedule_label=r["schedule_label"],
            purpose=r.get("purpose") or "",
            instructions=r.get("instructions") or "",
            is_critical=bool(r.get("is_critical", True)),
            prescribed_by=r.get("prescribed_by") or "",
            active=bool(r.get("active", True)),
            created_at=str(r["created_at"]),
            updated_at=str(r["updated_at"]),
        )

    def create_medication(self, payload: MedicationCreate) -> Medication:
        now = utc_now_iso()
        body = {
            "id": f"med-{uuid.uuid4().hex[:8]}",
            "patient_id": payload.patient_id,
            "name": payload.name,
            "dosage": payload.dosage,
            "frequency": payload.frequency,
            "schedule_time": payload.schedule_time,
            "schedule_label": payload.schedule_label,
            "purpose": payload.purpose.strip(),
            "instructions": payload.instructions.strip(),
            "is_critical": payload.is_critical,
            "prescribed_by": payload.prescribed_by.strip(),
            "active": True,
            "created_at": now,
            "updated_at": now,
        }
        try:
            rows = self._request("POST", "medications", json_body=body)
        except httpx.HTTPStatusError as exc:
            if self._is_missing_table_error(exc):
                self.pending_migrations.add("medications")
                return self._get_fallback_mem().create_medication(payload)
            raise
        r = rows[0]
        return Medication(**{**body, "created_at": str(r["created_at"]), "updated_at": str(r["updated_at"])})

    def update_medication(self, med_id: str, payload: MedicationUpdate) -> Medication | None:
        if "medications" in self.pending_migrations:
            return self._get_fallback_mem().update_medication(med_id, payload)
        updates = {
            k: (v.strip() if isinstance(v, str) else v)
            for k, v in payload.model_dump(exclude_none=True).items()
        }
        updates["updated_at"] = utc_now_iso()
        try:
            rows = self._request("PATCH", "medications", params={"id": f"eq.{med_id}"}, json_body=updates)
        except httpx.HTTPStatusError as exc:
            if self._is_missing_table_error(exc):
                self.pending_migrations.add("medications")
                return self._get_fallback_mem().update_medication(med_id, payload)
            raise
        if not rows:
            return None
        r = rows[0]
        return Medication(
            id=r["id"],
            patient_id=r["patient_id"],
            name=r["name"],
            dosage=r["dosage"],
            frequency=r["frequency"],
            schedule_time=r["schedule_time"],
            schedule_label=r["schedule_label"],
            purpose=r.get("purpose") or "",
            instructions=r.get("instructions") or "",
            is_critical=bool(r.get("is_critical", True)),
            prescribed_by=r.get("prescribed_by") or "",
            active=bool(r.get("active", True)),
            created_at=str(r["created_at"]),
            updated_at=str(r["updated_at"]),
        )

    def delete_medication(self, med_id: str) -> Medication | None:
        existing = self.get_medication(med_id)
        if not existing:
            return None
        if "medications" in self.pending_migrations:
            return self._get_fallback_mem().delete_medication(med_id)
        self._request("DELETE", "medications", params={"id": f"eq.{med_id}"})
        return existing

    def log_medication(self, med_id: str, payload: MedicationLogCreate) -> MedicationLog | None:
        med = self.get_medication(med_id)
        if not med:
            return None
        if "medications" in self.pending_migrations:
            return self._get_fallback_mem().log_medication(med_id, payload)
        target_date = payload.log_date or datetime.now(timezone(timedelta(hours=5, minutes=30))).strftime("%Y-%m-%d")
        now = utc_now_iso()
        existing_rows = self._request(
            "GET",
            "medication_logs",
            params={"medication_id": f"eq.{med_id}", "log_date": f"eq.{target_date}"},
        )
        if existing_rows:
            patch = {
                "status": payload.status,
                "taken_at": now if payload.status == "taken" else None,
                "confirmed_by": payload.confirmed_by,
                "note": payload.note.strip(),
            }
            rows = self._request(
                "PATCH",
                "medication_logs",
                params={"id": f"eq.{existing_rows[0]['id']}"},
                json_body=patch,
            )
            r = rows[0]
        else:
            body = {
                "id": f"medlog-{uuid.uuid4().hex[:8]}",
                "medication_id": med.id,
                "patient_id": med.patient_id,
                "log_date": target_date,
                "status": payload.status,
                "taken_at": now if payload.status == "taken" else None,
                "confirmed_by": payload.confirmed_by,
                "note": payload.note.strip(),
                "caregiver_notified": False,
                "created_at": now,
            }
            rows = self._request("POST", "medication_logs", json_body=body)
            r = rows[0]

        if payload.status in ("taken", "skipped"):
            from .events import broadcaster

            verb = "took" if payload.status == "taken" else "skipped"
            title = f"Medicine {payload.status}: {med.name}"
            msg = f"{payload.confirmed_by} {verb} {med.name} ({med.dosage})."
            sev = "success" if payload.status == "taken" else "warning"
            for role in ("family", "caregiver"):
                try:
                    self.add_notification(
                        target_role=role,  # type: ignore[arg-type]
                        request_id=None,
                        severity=sev,
                        title=title,
                        message=msg,
                    )
                except Exception:
                    pass
            broadcaster.publish(
                "medication_logged",
                patient_id=med.patient_id,
                title=title,
                message=msg,
                actor=payload.confirmed_by,
                severity=sev,
            )

        return MedicationLog(
            id=r["id"],
            medication_id=r["medication_id"],
            patient_id=r["patient_id"],
            log_date=r["log_date"],
            status=r["status"],
            taken_at=str(r["taken_at"]) if r.get("taken_at") else None,
            confirmed_by=r.get("confirmed_by") or "Asha Mehta",
            note=r.get("note") or "",
            caregiver_notified=bool(r.get("caregiver_notified", False)),
            created_at=str(r["created_at"]),
        )

    def list_medication_logs(
        self,
        patient_id: str = "older_adult",
        log_date: str | None = None,
    ) -> list[MedicationLog]:
        params: dict[str, str] = {"patient_id": f"eq.{patient_id}", "order": "created_at.desc"}
        if log_date:
            params["log_date"] = f"eq.{log_date}"
        try:
            rows = self._request("GET", "medication_logs", params=params)
        except httpx.HTTPStatusError as exc:
            if self._is_missing_table_error(exc):
                self.pending_migrations.add("medications")
                return self._get_fallback_mem().list_medication_logs(patient_id=patient_id, log_date=log_date)
            raise
        return [
            MedicationLog(
                id=r["id"],
                medication_id=r["medication_id"],
                patient_id=r["patient_id"],
                log_date=r["log_date"],
                status=r["status"],
                taken_at=str(r["taken_at"]) if r.get("taken_at") else None,
                confirmed_by=r.get("confirmed_by") or "Asha Mehta",
                note=r.get("note") or "",
                caregiver_notified=bool(r.get("caregiver_notified", False)),
                created_at=str(r["created_at"]),
            )
            for r in rows
        ]

    def check_missed_medications(self, patient_id: str = "older_adult") -> list[MedicationLog]:
        ist_now = datetime.now(timezone(timedelta(hours=5, minutes=30)))
        today_str = ist_now.strftime("%Y-%m-%d")
        now_hhmm = ist_now.strftime("%H:%M")
        meds = self.list_medications(patient_id=patient_id, log_date=today_str)
        if "medications" in self.pending_migrations:
            missed = self._get_fallback_mem().check_missed_medications(patient_id=patient_id)
            for log in missed:
                med = next((m for m in meds if m.id == log.medication_id), None)
                if med:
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
            return missed

        newly_missed: list[MedicationLog] = []
        for med in meds:
            if not med.is_critical or med.today_status != "pending":
                continue
            if med.schedule_time <= now_hhmm:
                log = self.log_medication(
                    med.id,
                    MedicationLogCreate(
                        status="missed",
                        log_date=today_str,
                        confirmed_by="System Reminder",
                        note=f"Missed {med.schedule_time} scheduled dose.",
                    ),
                )
                if log:
                    self._request(
                        "PATCH",
                        "medication_logs",
                        params={"id": f"eq.{log.id}"},
                        json_body={"caregiver_notified": True},
                    )
                    log.caregiver_notified = True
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
        try:
            rows = self._request(
                "GET",
                "appointments",
                params={"patient_id": f"eq.{patient_id}", "order": "appointment_date.asc,appointment_time.asc"},
            )
            self.pending_migrations.discard("appointments")
        except httpx.HTTPStatusError as exc:
            if self._is_missing_table_error(exc):
                self.pending_migrations.add("appointments")
                return self._get_fallback_mem().list_appointments(patient_id=patient_id)
            raise
        return [
            Appointment(
                id=r["id"],
                patient_id=r["patient_id"],
                doctor_name=r["doctor_name"],
                specialty=r.get("specialty") or "",
                clinic_name=r.get("clinic_name") or "",
                appointment_date=r["appointment_date"],
                appointment_time=r["appointment_time"],
                details=r.get("details") or "",
                status=r.get("status") or "upcoming",
                reminder_sent=bool(r.get("reminder_sent", False)),
                created_at=str(r["created_at"]),
                updated_at=str(r["updated_at"]),
            )
            for r in rows
        ]

    def get_appointment(self, appointment_id: str) -> Appointment | None:
        try:
            rows = self._request("GET", "appointments", params={"id": f"eq.{appointment_id}"})
        except httpx.HTTPStatusError as exc:
            if self._is_missing_table_error(exc):
                self.pending_migrations.add("appointments")
                return self._get_fallback_mem().get_appointment(appointment_id)
            raise
        if not rows:
            return None
        r = rows[0]
        return Appointment(
            id=r["id"],
            patient_id=r["patient_id"],
            doctor_name=r["doctor_name"],
            specialty=r.get("specialty") or "",
            clinic_name=r.get("clinic_name") or "",
            appointment_date=r["appointment_date"],
            appointment_time=r["appointment_time"],
            details=r.get("details") or "",
            status=r.get("status") or "upcoming",
            reminder_sent=bool(r.get("reminder_sent", False)),
            created_at=str(r["created_at"]),
            updated_at=str(r["updated_at"]),
        )

    def create_appointment(self, payload: AppointmentCreate) -> Appointment:
        now = utc_now_iso()
        body = {
            "id": f"appt-{uuid.uuid4().hex[:8]}",
            "patient_id": payload.patient_id,
            "doctor_name": payload.doctor_name,
            "specialty": payload.specialty.strip(),
            "clinic_name": payload.clinic_name.strip(),
            "appointment_date": payload.appointment_date,
            "appointment_time": payload.appointment_time,
            "details": payload.details.strip(),
            "status": "upcoming",
            "reminder_sent": False,
            "created_at": now,
            "updated_at": now,
        }
        try:
            rows = self._request("POST", "appointments", json_body=body)
        except httpx.HTTPStatusError as exc:
            if self._is_missing_table_error(exc):
                self.pending_migrations.add("appointments")
                appt = self._get_fallback_mem().create_appointment(payload)
                self.add_notification(
                    target_role="family",
                    request_id=None,
                    severity="info",
                    title="New doctor appointment added",
                    message=f"{appt.doctor_name} on {appt.appointment_date} at {appt.appointment_time}.",
                )
                return appt
            raise
        r = rows[0]
        appt = Appointment(**{**body, "created_at": str(r["created_at"]), "updated_at": str(r["updated_at"])})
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
        if "appointments" in self.pending_migrations:
            return self._get_fallback_mem().update_appointment(appointment_id, payload)
        updates = {
            k: (v.strip() if isinstance(v, str) else v)
            for k, v in payload.model_dump(exclude_none=True).items()
        }
        updates["updated_at"] = utc_now_iso()
        try:
            rows = self._request("PATCH", "appointments", params={"id": f"eq.{appointment_id}"}, json_body=updates)
        except httpx.HTTPStatusError as exc:
            if self._is_missing_table_error(exc):
                self.pending_migrations.add("appointments")
                return self._get_fallback_mem().update_appointment(appointment_id, payload)
            raise
        if not rows:
            return None
        r = rows[0]
        return Appointment(
            id=r["id"],
            patient_id=r["patient_id"],
            doctor_name=r["doctor_name"],
            specialty=r.get("specialty") or "",
            clinic_name=r.get("clinic_name") or "",
            appointment_date=r["appointment_date"],
            appointment_time=r["appointment_time"],
            details=r.get("details") or "",
            status=r.get("status") or "upcoming",
            reminder_sent=bool(r.get("reminder_sent", False)),
            created_at=str(r["created_at"]),
            updated_at=str(r["updated_at"]),
        )

    def delete_appointment(self, appointment_id: str) -> Appointment | None:
        existing = self.get_appointment(appointment_id)
        if not existing:
            return None
        if "appointments" in self.pending_migrations:
            return self._get_fallback_mem().delete_appointment(appointment_id)
        self._request("DELETE", "appointments", params={"id": f"eq.{appointment_id}"})
        return existing

    def check_appointment_reminders(self, patient_id: str = "older_adult") -> list[Appointment]:
        today = datetime.now(timezone(timedelta(hours=5, minutes=30))).date()
        today_str = today.isoformat()
        tomorrow_str = (today + timedelta(days=1)).isoformat()
        appts = self.list_appointments(patient_id=patient_id)
        reminded: list[Appointment] = []

        for appt in appts:
            if appt.status != "upcoming" or appt.reminder_sent:
                continue
            if appt.appointment_date in (today_str, tomorrow_str):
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
                if "appointments" in self.pending_migrations:
                    self._get_fallback_mem().check_appointment_reminders(patient_id=patient_id)
                else:
                    self._request(
                        "PATCH",
                        "appointments",
                        params={"id": f"eq.{appt.id}"},
                        json_body={"reminder_sent": True, "updated_at": utc_now_iso()},
                    )
                appt.reminder_sent = True
                reminded.append(appt)
        return reminded

    # ---------- Phone + OTP Authentication ----------
    def get_profile_by_phone(self, phone: str) -> Profile | None:
        target = _normalize_phone(phone)
        profiles = self.list_profiles()
        return next((p for p in profiles if _normalize_phone(p.phone) == target), None)

    def register_profile(
        self,
        phone: str,
        name: str,
        role: UserRole = "older_adult",
        age: int | None = None,
        blood_group: str | None = None,
    ) -> Profile:
        norm_phone = _normalize_phone(phone)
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
        body = {
            "id": user_id,
            "role": role,
            "initials": _make_initials(name),
            "name": name.strip(),
            "role_label": role_labels[role],
            "subtitle": subtitles[role],
            "phone": norm_phone,
        }
        rows = self._request("POST", "profiles", json_body=body)
        r = rows[0]
        if role == "older_adult":
            med_body = {
                "patient_id": user_id,
                "patient_name": r["name"],
                "age": age or 65,
                "blood_group": (blood_group or "Not specified").strip(),
                "weight": "Not specified",
                "primary_doctor": "Not assigned yet",
                "clinic_name": "Not specified",
                "doctor_phone": "",
                "allergies": [],
                "conditions": [],
                "medicines": [],
                "recent_visits": [],
                "updated_at": utc_now_iso(),
            }
            self._request("POST", "medical_histories", json_body=med_body)
        return Profile(
            id=r["id"],
            role=r["role"],
            initials=r["initials"],
            name=r["name"],
            role_label=r["role_label"],
            subtitle=r["subtitle"],
            phone=r["phone"],
        )

    def create_otp(self, phone: str, mode: str) -> tuple[str, str]:
        norm_phone = _normalize_phone(phone)
        raw_otp = f"{secrets.randbelow(1000000):06d}"
        expires_at = (datetime.now(timezone.utc) + timedelta(minutes=5)).isoformat()
        body = {
            "phone": norm_phone,
            "otp_hash": _hash_otp(norm_phone, raw_otp),
            "mode": mode,
            "expires_at": expires_at,
            "attempts": 0,
            "created_at": utc_now_iso(),
        }
        try:
            existing = self._request("GET", "otp_codes", params={"phone": f"eq.{norm_phone}"})
            if existing:
                self._request("PATCH", "otp_codes", params={"phone": f"eq.{norm_phone}"}, json_body=body)
            else:
                self._request("POST", "otp_codes", json_body=body)
            self.pending_migrations.discard("otp_codes")
            return norm_phone, raw_otp
        except httpx.HTTPStatusError as exc:
            if self._is_missing_table_error(exc):
                self.pending_migrations.add("otp_codes")
                mem = self._get_fallback_mem()
                mem.otp_codes[norm_phone] = {
                    "otp_hash": body["otp_hash"],
                    "mode": mode,
                    "expires_at": datetime.now(timezone.utc).timestamp() + 300,
                    "attempts": 0,
                }
                return norm_phone, raw_otp
            raise

    def verify_otp(self, phone: str, otp: str, mode: str) -> str:
        norm_phone = _normalize_phone(phone)
        if "otp_codes" in self.pending_migrations:
            return self._get_fallback_mem().verify_otp(phone, otp, mode)
        try:
            rows = self._request("GET", "otp_codes", params={"phone": f"eq.{norm_phone}"})
        except httpx.HTTPStatusError as exc:
            if self._is_missing_table_error(exc):
                self.pending_migrations.add("otp_codes")
                return self._get_fallback_mem().verify_otp(phone, otp, mode)
            raise
        if not rows or rows[0]["mode"] != mode:
            raise ValueError("No active OTP found for this phone number. Please request a new OTP.")
        record = rows[0]
        if datetime.now(timezone.utc).timestamp() > _iso_to_epoch(str(record["expires_at"])):
            self._request("DELETE", "otp_codes", params={"phone": f"eq.{norm_phone}"})
            raise ValueError("OTP has expired. Please request a new OTP.")
        if int(record.get("attempts", 0)) >= 5:
            self._request("DELETE", "otp_codes", params={"phone": f"eq.{norm_phone}"})
            raise ValueError("Too many invalid OTP attempts. Please request a new OTP.")
        if record["otp_hash"] != _hash_otp(norm_phone, otp.strip()):
            self._request(
                "PATCH",
                "otp_codes",
                params={"phone": f"eq.{norm_phone}"},
                json_body={"attempts": int(record.get("attempts", 0)) + 1},
            )
            raise ValueError("Invalid OTP code. Please check and try again.")
        self._request("DELETE", "otp_codes", params={"phone": f"eq.{norm_phone}"})
        return norm_phone

    def create_session(self, user_id: str) -> str:
        token = secrets.token_urlsafe(32)
        expires_at = (datetime.now(timezone.utc) + timedelta(days=7)).isoformat()
        try:
            self._request(
                "POST",
                "user_sessions",
                json_body={"token": token, "user_id": user_id, "expires_at": expires_at},
            )
            self.pending_migrations.discard("user_sessions")
            return token
        except httpx.HTTPStatusError as exc:
            if self._is_missing_table_error(exc):
                self.pending_migrations.add("user_sessions")
                mem = self._get_fallback_mem()
                mem.user_sessions[token] = {
                    "user_id": user_id,
                    "expires_at": datetime.now(timezone.utc).timestamp() + 86400 * 7,
                }
                return token
            raise

    def get_session_user(self, token: str) -> Profile | None:
        now = datetime.now(timezone.utc).timestamp()
        with self._session_cache_lock:
            cached = self._session_cache.get(token)
            if cached is not None:
                expires_at_cache, cached_profile = cached
                if now < expires_at_cache:
                    return cached_profile
                self._session_cache.pop(token, None)

        if "user_sessions" in self.pending_migrations:
            sess = self._get_fallback_mem().user_sessions.get(token)
            if not sess:
                return None
            return self.get_profile(sess["user_id"])
        try:
            rows = self._request("GET", "user_sessions", params={"token": f"eq.{token}"})
        except httpx.HTTPStatusError as exc:
            if self._is_missing_table_error(exc):
                self.pending_migrations.add("user_sessions")
                sess = self._get_fallback_mem().user_sessions.get(token)
                return self.get_profile(sess["user_id"]) if sess else None
            raise
        if not rows:
            return None
        sess = rows[0]
        sess_exp = _iso_to_epoch(str(sess["expires_at"]))
        if now > sess_exp:
            self._request("DELETE", "user_sessions", params={"token": f"eq.{token}"})
            return None
        profile = self.get_profile(sess["user_id"])
        if profile is not None:
            with self._session_cache_lock:
                if len(self._session_cache) > 1000:
                    expired = [k for k, (exp, _) in self._session_cache.items() if now >= exp]
                    for k in expired:
                        self._session_cache.pop(k, None)
                self._session_cache[token] = (min(sess_exp, now + self._session_cache_ttl), profile)
        return profile

    def delete_session(self, token: str) -> None:
        with self._session_cache_lock:
            self._session_cache.pop(token, None)
        if "user_sessions" in self.pending_migrations:
            self._get_fallback_mem().user_sessions.pop(token, None)
            return
        try:
            self._request("DELETE", "user_sessions", params={"token": f"eq.{token}"})
        except httpx.HTTPStatusError as exc:
            if self._is_missing_table_error(exc):
                self.pending_migrations.add("user_sessions")
                self._get_fallback_mem().user_sessions.pop(token, None)
                return
            raise

    # ---------- Family Pairing Codes ----------
    @staticmethod
    def _generate_pair_code() -> str:
        alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
        return "".join(secrets.choice(alphabet) for _ in range(6))

    def get_or_create_family_code(self, patient_id: str) -> FamilyCodeResult:
        if "family_codes" in self.pending_migrations:
            return self._get_fallback_mem().get_or_create_family_code(patient_id)
        try:
            rows = self._request("GET", "family_codes", params={"patient_id": f"eq.{patient_id}"})
            self.pending_migrations.discard("family_codes")
        except httpx.HTTPStatusError as exc:
            if self._is_missing_table_error(exc):
                self.pending_migrations.add("family_codes")
                return self._get_fallback_mem().get_or_create_family_code(patient_id)
            raise
        if rows:
            r = rows[0]
            return FamilyCodeResult(
                patient_id=r["patient_id"],
                code=r["code"],
                updated_at=str(r.get("updated_at") or r.get("created_at") or utc_now_iso()),
            )
        return self.regenerate_family_code(patient_id)

    def regenerate_family_code(self, patient_id: str) -> FamilyCodeResult:
        if "family_codes" in self.pending_migrations:
            return self._get_fallback_mem().regenerate_family_code(patient_id)
        code = self._generate_pair_code()
        now = utc_now_iso()
        try:
            existing = self._request("GET", "family_codes", params={"patient_id": f"eq.{patient_id}"})
            if existing:
                rows = self._request(
                    "PATCH",
                    "family_codes",
                    params={"patient_id": f"eq.{patient_id}"},
                    json_body={"code": code, "updated_at": now},
                )
            else:
                rows = self._request(
                    "POST",
                    "family_codes",
                    json_body={"patient_id": patient_id, "code": code, "updated_at": now},
                )
            self.pending_migrations.discard("family_codes")
            r = rows[0] if rows else {"patient_id": patient_id, "code": code, "updated_at": now}
            return FamilyCodeResult(
                patient_id=r["patient_id"],
                code=r["code"],
                updated_at=str(r.get("updated_at") or now),
            )
        except httpx.HTTPStatusError as exc:
            if self._is_missing_table_error(exc):
                self.pending_migrations.add("family_codes")
                return self._get_fallback_mem().regenerate_family_code(patient_id)
            raise

    def connect_with_family_code(self, code: str, member: Profile) -> FamilyLinkMember:
        norm = code.strip().upper().replace("-", "").replace(" ", "")
        if "family_codes" in self.pending_migrations or "family_links" in self.pending_migrations:
            return self._get_fallback_mem().connect_with_family_code(norm, member)
        try:
            code_rows = self._request("GET", "family_codes", params={"code": f"eq.{norm}"})
        except httpx.HTTPStatusError as exc:
            if self._is_missing_table_error(exc):
                self.pending_migrations.add("family_codes")
                return self._get_fallback_mem().connect_with_family_code(norm, member)
            raise
        if not code_rows:
            raise ValueError("Invalid family connect code. Please ask the senior citizen to check their code.")
        patient_id = code_rows[0]["patient_id"]
        patient = self.get_profile(patient_id)
        role_val = "family" if member.role == "family" else "caregiver"
        try:
            existing = self._request(
                "GET",
                "family_links",
                params={"patient_id": f"eq.{patient_id}", "member_user_id": f"eq.{member.id}"},
            )
            if existing:
                r = existing[0]
                return FamilyLinkMember(
                    id=r["id"],
                    patient_id=r["patient_id"],
                    patient_name=patient.name if patient else patient_id,
                    member_user_id=r["member_user_id"],
                    member_name=r["member_name"],
                    member_role=r["member_role"],
                    member_phone=r.get("member_phone") or "",
                    created_at=str(r["created_at"]),
                )
            body = {
                "id": f"link-{uuid.uuid4().hex[:8]}",
                "patient_id": patient_id,
                "member_user_id": member.id,
                "member_name": member.name,
                "member_role": role_val,
                "member_phone": member.phone or "",
            }
            created = self._request("POST", "family_links", json_body=body)[0]
            self.pending_migrations.discard("family_links")
            return FamilyLinkMember(
                id=created["id"],
                patient_id=created["patient_id"],
                patient_name=patient.name if patient else patient_id,
                member_user_id=created["member_user_id"],
                member_name=created["member_name"],
                member_role=created["member_role"],
                member_phone=created.get("member_phone") or "",
                created_at=str(created["created_at"]),
            )
        except httpx.HTTPStatusError as exc:
            if self._is_missing_table_error(exc):
                self.pending_migrations.add("family_links")
                return self._get_fallback_mem().connect_with_family_code(norm, member)
            raise

    def list_linked_seniors(self, member_user_id: str) -> list[FamilyLinkMember]:
        if "family_links" in self.pending_migrations:
            return self._get_fallback_mem().list_linked_seniors(member_user_id)
        try:
            rows = self._request("GET", "family_links", params={"member_user_id": f"eq.{member_user_id}"})
        except httpx.HTTPStatusError as exc:
            if self._is_missing_table_error(exc):
                self.pending_migrations.add("family_links")
                return self._get_fallback_mem().list_linked_seniors(member_user_id)
            raise
        profiles_by_id = {p.id: p.name for p in self.list_profiles()}
        return [
            FamilyLinkMember(
                id=r["id"],
                patient_id=r["patient_id"],
                patient_name=profiles_by_id.get(r["patient_id"], r["patient_id"]),
                member_user_id=r["member_user_id"],
                member_name=r["member_name"],
                member_role=r["member_role"],
                member_phone=r.get("member_phone") or "",
                created_at=str(r["created_at"]),
            )
            for r in rows
        ]

    def list_linked_members(self, patient_id: str) -> list[FamilyLinkMember]:
        if "family_links" in self.pending_migrations:
            return self._get_fallback_mem().list_linked_members(patient_id)
        try:
            rows = self._request("GET", "family_links", params={"patient_id": f"eq.{patient_id}"})
        except httpx.HTTPStatusError as exc:
            if self._is_missing_table_error(exc):
                self.pending_migrations.add("family_links")
                return self._get_fallback_mem().list_linked_members(patient_id)
            raise
        patient = self.get_profile(patient_id)
        pname = patient.name if patient else patient_id
        return [
            FamilyLinkMember(
                id=r["id"],
                patient_id=r["patient_id"],
                patient_name=pname,
                member_user_id=r["member_user_id"],
                member_name=r["member_name"],
                member_role=r["member_role"],
                member_phone=r.get("member_phone") or "",
                created_at=str(r["created_at"]),
            )
            for r in rows
        ]
