"""
Supabase Postgres repository powered by PostgREST over httpx (zero extra deps).

Uses SUPABASE_SERVICE_ROLE_KEY strictly on the server side so RLS stays locked
down and sensitive medical data is never exposed to public client keys.
"""

from datetime import datetime, timezone
import uuid
from typing import Any

import httpx

from .models import (
    AuthorisedPerson,
    AuthorisedPersonCreate,
    CareRequest,
    CareRequestCreate,
    CheckIn,
    CheckInCreate,
    MedicalHistory,
    NotificationItem,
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


class SupabaseStore:
    """Drop-in replacement for CareCircleStore backed by Supabase Postgres."""

    storage_mode = "supabase"

    def __init__(self, url: str, service_role_key: str) -> None:
        self.base_url = f"{url.rstrip('/')}/rest/v1"
        self.headers = {
            "apikey": service_role_key,
            "Authorization": f"Bearer {service_role_key}",
            "Content-Type": "application/json",
            "Prefer": "return=representation",
        }

    def _request(
        self,
        method: str,
        table: str,
        params: dict[str, str] | None = None,
        json_body: dict[str, Any] | list[dict[str, Any]] | None = None,
    ) -> Any:
        with httpx.Client(timeout=15.0) as client:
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

    def reset_seed_data(self) -> None:
        raise NotImplementedError("Reset demo data is disabled when connected to Supabase.")
