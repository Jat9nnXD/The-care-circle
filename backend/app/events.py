"""
Lightweight Server-Sent Events (SSE) broadcast hub for real-time Care Circle sync.

Whenever any user (senior, family member, or caregiver) logs a medicine, checks in,
creates/updates an appointment, updates a care request, or triggers SOS, all other
connected phones receive the event immediately and sync their UI in real time.
"""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
import json
import threading
from typing import Any


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class EventBroadcaster:
    """Thread-safe async pub/sub broadcaster compatible with FastAPI sync endpoints."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._subscribers: list[tuple[asyncio.AbstractEventLoop, asyncio.Queue[str]]] = []

    def subscribe(self) -> tuple[asyncio.AbstractEventLoop, asyncio.Queue[str]]:
        loop = asyncio.get_running_loop()
        queue: asyncio.Queue[str] = asyncio.Queue(maxsize=64)
        with self._lock:
            self._subscribers.append((loop, queue))
        return loop, queue

    def unsubscribe(self, entry: tuple[asyncio.AbstractEventLoop, asyncio.Queue[str]]) -> None:
        with self._lock:
            if entry in self._subscribers:
                self._subscribers.remove(entry)

    def publish(
        self,
        event_type: str,
        *,
        patient_id: str = "older_adult",
        title: str = "Care Circle updated",
        message: str = "",
        actor: str = "",
        severity: str = "info",
    ) -> None:
        payload = json.dumps(
            {
                "type": event_type,
                "patient_id": patient_id,
                "title": title,
                "message": message,
                "actor": actor,
                "severity": severity,
                "ts": _utc_now_iso(),
            }
        )
        frame = f"event: care_sync\ndata: {payload}\n\n"
        with self._lock:
            subscribers = list(self._subscribers)

        for loop, queue in subscribers:
            try:
                if loop.is_closed():
                    continue
                loop.call_soon_threadsafe(self._safe_put, queue, frame)
            except Exception:
                # Ignore closed/stale loops cleanly
                pass

    @staticmethod
    def _safe_put(queue: asyncio.Queue[str], item: str) -> None:
        if queue.full():
            try:
                queue.get_nowait()
            except Exception:
                return
        try:
            queue.put_nowait(item)
        except Exception:
            pass


broadcaster = EventBroadcaster()
