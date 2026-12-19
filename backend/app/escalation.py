"""Pending-task escalation rules for unresolved help requests."""

import time

from . import config
from .models import CareRequest
from .store import CareCircleStore, utc_now_iso


def escalate_single_request(
    data_store: CareCircleStore,
    request: CareRequest,
    reason: str,
) -> CareRequest:
    """Escalate a pending or assigned (not yet accepted/completed) request to backup contact."""
    if request.status == "completed":
        raise ValueError("Completed requests cannot be escalated.")

    backup = data_store.get_backup_contact()
    backup_name = f"{backup.name} ({backup.relation})" if backup else "Backup Family Member"

    request.status = "escalated"
    request.escalated_to = backup_name
    request.updated_at = utc_now_iso()
    request.status_note = f"Escalated to {backup_name}. Reason: {reason}"
    request = data_store.update_request(request)

    data_store.add_notification(
        target_role="family",
        request_id=request.id,
        severity="urgent",
        title="Escalation alert",
        message=f"\"{request.title}\" was escalated to {backup_name}. {reason}",
    )
    data_store.add_notification(
        target_role="older_adult",
        request_id=request.id,
        severity="warning",
        title="We alerted your backup contact",
        message=f"No one replied yet, so we notified {backup_name} about your request.",
    )
    return request


def run_auto_escalation_check(
    data_store: CareCircleStore,
    timeout_minutes: int | None = None,
) -> list[CareRequest]:
    """Escalate any pending/assigned request older than timeout_minutes."""
    threshold_minutes = (
        config.ESCALATION_TIMEOUT_MINUTES if timeout_minutes is None else max(0, timeout_minutes)
    )
    cutoff_seconds = threshold_minutes * 60
    now = time.time()

    escalated: list[CareRequest] = []
    for req in data_store.list_requests():
        if req.status in ("pending", "assigned"):
            age_seconds = now - req.created_epoch
            if age_seconds >= cutoff_seconds:
                updated = escalate_single_request(
                    data_store,
                    req,
                    f"No response received after {threshold_minutes} minute(s).",
                )
                escalated.append(updated)
    return escalated
