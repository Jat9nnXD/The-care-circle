"""
Autonomous AI care-coordination & escalation engine for Care Circle.

Responsibilities:
- Automatic event detection (missed critical medications, due appointments, urgent symptoms/SOS)
- AI-triggered caregiver assignment & follow-up
- Automatic escalation to authorised family/backup contacts on decline or timeout
- Strictly coordinates care (never makes clinical/medical diagnoses); notifications are simulated for demo.
"""

from __future__ import annotations

from typing import Any

from . import config
from .escalation import escalate_single_request, run_auto_escalation_check
from .models import CareRequest, CareRequestCreate
from .store import utc_now_iso


def _find_on_duty_caregiver(data_store: Any):
    people = data_store.list_authorised_people()
    for p in people:
        if "caregiver" in p.role.lower():
            return p
    return next((p for p in people if not p.primary), None)


def create_and_assign_care_task(
    data_store: Any,
    patient_id: str,
    category: str,
    title: str,
    details: str,
    destination: str,
    preferred_time: str,
    urgency: str = "Urgent",
) -> CareRequest:
    """Create a coordination task and automatically assign the on-duty caregiver (or escalate)."""
    req = data_store.create_request(
        CareRequestCreate(
            patient_id=patient_id,
            category=category,
            title=title,
            details=details,
            destination=destination,
            preferred_time=preferred_time,
            urgency=urgency,  # type: ignore[arg-type]
            confirmed_by_user=True,
        )
    )
    caregiver = _find_on_duty_caregiver(data_store)
    if caregiver:
        req.assigned_person_id = caregiver.id
        req.assigned_to = caregiver.name
        req.status = "assigned"
        req.updated_at = utc_now_iso()
        req.status_note = (
            f"AI Coordinator auto-assigned to {caregiver.name} ({caregiver.relation}). "
            "Awaiting Accept / Decline."
        )
        req = data_store.update_request(req)
        data_store.add_notification(
            target_role="caregiver",
            request_id=req.id,
            severity="urgent",
            title=f"AI Assigned: {title}",
            message=(
                f"[Simulated Alert] {details} Please Accept or Decline immediately."
            ),
        )
        data_store.add_notification(
            target_role="family",
            request_id=req.id,
            severity="info",
            title="AI Coordinator assigned caregiver",
            message=f"{caregiver.name} was notified for: {title}. Monitoring response.",
        )
    else:
        req = escalate_single_request(
            data_store,
            req,
            "No on-duty caregiver available; escalated directly to family/backup contact.",
        )
    return req


def run_autonomous_coordination(
    data_store: Any,
    patient_id: str = "older_adult",
    timeout_minutes: int | None = None,
) -> dict[str, Any]:
    """Run all automatic event detections and escalations in one idempotent pass."""
    missed_logs = data_store.check_missed_medications(patient_id=patient_id)
    meds_by_id = {m.id: m for m in data_store.list_medications(patient_id=patient_id)}

    auto_created_requests: list[CareRequest] = []
    for log in missed_logs:
        med = meds_by_id.get(log.medication_id)
        med_name = med.name if med else log.medication_id
        med_time = med.schedule_time if med else "scheduled time"
        req = create_and_assign_care_task(
            data_store=data_store,
            patient_id=patient_id,
            category="Medicines",
            title=f"Missed dose follow-up: {med_name}",
            details=f"AI detected missed critical dose ({med_name}) scheduled at {med_time}.",
            destination="Home",
            preferred_time="Immediately",
            urgency="Urgent",
        )
        auto_created_requests.append(req)

    reminded_appointments = data_store.check_appointment_reminders(patient_id=patient_id)
    escalated_requests = run_auto_escalation_check(
        data_store,
        timeout_minutes=config.ESCALATION_TIMEOUT_MINUTES if timeout_minutes is None else timeout_minutes,
    )

    return {
        "missed_medications_detected": len(missed_logs),
        "auto_assigned_tasks": [r.id for r in auto_created_requests],
        "appointment_reminders_sent": len(reminded_appointments),
        "escalated_requests": [r.id for r in escalated_requests],
    }
