r"""Automated API and store-parity tests for The Care Circle FastAPI backend.

Runs entirely against an isolated in-memory CareCircleStore so live Supabase
data is never touched during automated tests.

Run from backend/:
    .\venv\Scripts\python.exe -m unittest discover -s tests -v
"""

from __future__ import annotations

import ast
import pathlib
import sys
import unittest
from unittest.mock import patch

BACKEND_DIR = pathlib.Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi.testclient import TestClient

from app import main
from app.store import CareCircleStore
from app.supabase_store import SupabaseStore


class CareCircleApiTests(unittest.TestCase):
    def setUp(self) -> None:
        self.mem_store = CareCircleStore()
        self.store_patch = patch.object(main, "store", self.mem_store)
        self.store_patch.start()
        self.family_token = self.mem_store.create_session("family")
        self.oa_token = self.mem_store.create_session("older_adult")
        self.client = TestClient(
            main.app,
            headers={"Authorization": f"Bearer {self.family_token}"},
        )
        self.anon_client = TestClient(main.app)
        self.oa_client = TestClient(
            main.app,
            headers={"Authorization": f"Bearer {self.oa_token}"},
        )

    def tearDown(self) -> None:
        self.store_patch.stop()

    def test_root_and_health(self) -> None:
        r_root = self.client.get("/")
        self.assertEqual(r_root.status_code, 200)
        self.assertEqual(r_root.json()["storage"], "in_memory")

        r_health = self.client.get("/health")
        self.assertEqual(r_health.status_code, 200)
        body = r_health.json()
        self.assertTrue(body["ok"])
        self.assertEqual(body["storage_mode"], "in_memory")
        self.assertEqual(body["request_count"], 2)

    def test_profiles_and_medical_history(self) -> None:
        r_profiles = self.client.get("/api/profiles")
        self.assertEqual(r_profiles.status_code, 200)
        self.assertEqual(len(r_profiles.json()), 3)

        r_med = self.client.get("/api/medical-history/older_adult")
        self.assertEqual(r_med.status_code, 200)
        self.assertEqual(r_med.json()["patient_name"], "Asha Mehta")

        r_missing = self.client.get("/api/medical-history/unknown")
        self.assertEqual(r_missing.status_code, 404)

    def test_authorised_people_crud_and_guards(self) -> None:
        initial = self.client.get("/api/authorised-people").json()
        self.assertGreaterEqual(len(initial), 3)

        r_bad = self.client.post(
            "/api/authorised-people",
            json={"name": "   ", "relation": "Friend", "phone": "9876543210"},
        )
        self.assertEqual(r_bad.status_code, 422)

        r_create = self.client.post(
            "/api/authorised-people",
            json={"name": "Meera Nair", "relation": "Neighbour", "phone": "9876543210"},
        )
        self.assertEqual(r_create.status_code, 201)
        person_id = r_create.json()["id"]

        r_del = self.client.delete(f"/api/authorised-people/{person_id}")
        self.assertEqual(r_del.status_code, 200)

        r_del_missing = self.client.delete(f"/api/authorised-people/{person_id}")
        self.assertEqual(r_del_missing.status_code, 404)

        primary = next(p for p in initial if p["primary"])
        r_del_primary = self.client.delete(f"/api/authorised-people/{primary['id']}")
        self.assertEqual(r_del_primary.status_code, 400)

    def test_analyze_request_fallback(self) -> None:
        with patch.object(main.config, "GEMINI_API_KEY", ""), patch.object(
            main.config, "OPENAI_API_KEY", ""
        ):
            r = self.client.post(
                "/api/requests/analyze",
                json={"text": "I need an auto to go to the hospital."},
            )
        self.assertEqual(r.status_code, 200)
        body = r.json()
        self.assertFalse(body["ready_to_confirm"])
        self.assertIn("destination", body["missing_fields"])
        self.assertIn("preferred_time", body["missing_fields"])
        self.assertTrue(body["booking_disclaimer"])

    def test_care_request_full_lifecycle_and_guards(self) -> None:
        r_unconfirmed = self.client.post(
            "/api/requests",
            json={
                "patient_id": "older_adult",
                "category": "Transport",
                "title": "Auto to clinic",
                "destination": "City Clinic",
                "preferred_time": "Today, 5:00 PM",
                "urgency": "Normal",
                "confirmed_by_user": False,
            },
        )
        self.assertEqual(r_unconfirmed.status_code, 400)

        r_bad_patient = self.client.post(
            "/api/requests",
            json={
                "patient_id": "ghost",
                "category": "Transport",
                "title": "Auto to clinic",
                "destination": "City Clinic",
                "preferred_time": "Today, 5:00 PM",
                "confirmed_by_user": True,
            },
        )
        self.assertEqual(r_bad_patient.status_code, 404)

        r_create = self.client.post(
            "/api/requests",
            json={
                "patient_id": "older_adult",
                "category": "Transport",
                "title": "Auto to clinic",
                "destination": "City Clinic",
                "preferred_time": "Today, 5:00 PM",
                "urgency": "Important",
                "confirmed_by_user": True,
            },
        )
        self.assertEqual(r_create.status_code, 201)
        req_id = r_create.json()["id"]

        # Cannot complete before accepting
        r_early_done = self.client.patch(
            f"/api/requests/{req_id}/status",
            json={"action": "complete", "actor_name": "Priya Sharma", "actor_role": "caregiver"},
        )
        self.assertEqual(r_early_done.status_code, 400)

        # Assign -> Accept -> Complete
        r_assign = self.client.patch(
            f"/api/requests/{req_id}/assign",
            json={"person_id": "p3"},
        )
        self.assertEqual(r_assign.status_code, 200)
        self.assertEqual(r_assign.json()["status"], "assigned")

        r_reject = self.client.patch(
            f"/api/requests/{req_id}/status",
            json={
                "action": "reject",
                "actor_name": "Priya Sharma",
                "actor_role": "caregiver",
                "note": "In traffic",
            },
        )
        self.assertEqual(r_reject.status_code, 200)
        self.assertEqual(r_reject.json()["status"], "pending")

        r_accept = self.client.patch(
            f"/api/requests/{req_id}/status",
            json={"action": "accept", "actor_name": "Priya Sharma", "actor_role": "caregiver"},
        )
        self.assertEqual(r_accept.status_code, 200)
        self.assertEqual(r_accept.json()["status"], "accepted")

        r_done = self.client.patch(
            f"/api/requests/{req_id}/status",
            json={"action": "complete", "actor_name": "Priya Sharma", "actor_role": "caregiver"},
        )
        self.assertEqual(r_done.status_code, 200)
        self.assertEqual(r_done.json()["status"], "completed")

        # Completed task cannot be reassigned or escalated
        r_reassign = self.client.patch(f"/api/requests/{req_id}/assign", json={"person_id": "p1"})
        self.assertEqual(r_reassign.status_code, 400)
        r_esc = self.client.post(f"/api/requests/{req_id}/escalate", json={})
        self.assertEqual(r_esc.status_code, 400)

    def test_check_ins_and_profile_guard(self) -> None:
        r_bad = self.client.post(
            "/api/check-ins",
            json={"patient_id": "does_not_exist", "state": "fine"},
        )
        self.assertEqual(r_bad.status_code, 404)

        r_ok = self.client.post(
            "/api/check-ins",
            json={"patient_id": "older_adult", "state": "need_check", "note": "Feeling dizzy"},
        )
        self.assertEqual(r_ok.status_code, 201)
        self.assertEqual(r_ok.json()["patient_name"], "Asha Mehta")
        self.assertEqual(len(self.client.get("/api/check-ins").json()), 1)

    def test_notifications_single_and_mark_all_read(self) -> None:
        self.mem_store.add_notification("older_adult", "OA1", "msg 1")
        self.mem_store.add_notification("family", "FAM1", "msg 2")
        self.mem_store.add_notification("family", "FAM2", "msg 3")

        r_oa_unread = self.client.get("/api/notifications?role=older_adult&unread_only=true")
        self.assertEqual(r_oa_unread.status_code, 200)
        oa_count_before = len(r_oa_unread.json())
        self.assertGreaterEqual(oa_count_before, 2)

        r_mark_family = self.client.post("/api/notifications/read-all?role=family")
        self.assertEqual(r_mark_family.status_code, 200)
        self.assertEqual(r_mark_family.json(), {"updated_count": 2, "role": "family"})

        # Family unread is now 0; older_adult unread is untouched
        self.assertEqual(
            len(self.client.get("/api/notifications?role=family&unread_only=true").json()),
            0,
        )
        self.assertEqual(
            len(self.client.get("/api/notifications?role=older_adult&unread_only=true").json()),
            oa_count_before,
        )

        # Mark remaining read across all roles
        r_mark_all = self.client.post("/api/notifications/read-all")
        self.assertEqual(r_mark_all.status_code, 200)
        self.assertEqual(r_mark_all.json()["updated_count"], oa_count_before)
        self.assertEqual(
            len(self.client.get("/api/notifications?unread_only=true").json()),
            0,
        )

    def test_pharmacy_order_lifecycle_and_guards(self) -> None:
        pharmacies = self.client.get("/api/pharmacies").json()
        self.assertEqual(len(pharmacies), 3)

        r_unconfirmed = self.client.post(
            "/api/pharmacy-orders",
            json={
                "patient_id": "older_adult",
                "pharmacy_id": "pharm-apollo",
                "medicines": ["Telmisartan 40 mg"],
                "fulfillment": "delivery",
                "confirmed_by_user": False,
            },
        )
        self.assertEqual(r_unconfirmed.status_code, 400)

        r_missing_pharm = self.client.post(
            "/api/pharmacy-orders",
            json={
                "patient_id": "older_adult",
                "pharmacy_id": "pharm-nope",
                "medicines": ["Telmisartan 40 mg"],
                "fulfillment": "delivery",
                "confirmed_by_user": True,
            },
        )
        self.assertEqual(r_missing_pharm.status_code, 404)

        r_blank_meds = self.client.post(
            "/api/pharmacy-orders",
            json={
                "patient_id": "older_adult",
                "pharmacy_id": "pharm-apollo",
                "medicines": ["   "],
                "fulfillment": "delivery",
                "confirmed_by_user": True,
            },
        )
        self.assertEqual(r_blank_meds.status_code, 422)

        r_create = self.client.post(
            "/api/pharmacy-orders",
            json={
                "patient_id": "older_adult",
                "pharmacy_id": "pharm-apollo",
                "medicines": ["Telmisartan 40 mg", "Metformin 500 mg"],
                "fulfillment": "delivery",
                "confirmed_by_user": True,
            },
        )
        self.assertEqual(r_create.status_code, 201)
        order_id = r_create.json()["id"]

        # Reject invalid jump
        r_jump = self.client.patch(
            f"/api/pharmacy-orders/{order_id}/status",
            json={"status": "delivered"},
        )
        self.assertEqual(r_jump.status_code, 400)

        for next_status in ("confirmed", "preparing", "ready", "delivered"):
            r_step = self.client.patch(
                f"/api/pharmacy-orders/{order_id}/status",
                json={"status": next_status},
            )
            self.assertEqual(r_step.status_code, 200)
            self.assertEqual(r_step.json()["status"], next_status)

        # Delivered is terminal
        r_terminal = self.client.patch(
            f"/api/pharmacy-orders/{order_id}/status",
            json={"status": "cancelled"},
        )
        self.assertEqual(r_terminal.status_code, 400)

    def test_delivery_guard_for_pickup_only_pharmacy(self) -> None:
        pharm = self.mem_store.get_pharmacy("pharm-carefirst")
        assert pharm is not None
        pharm.supports_delivery = False

        r = self.client.post(
            "/api/pharmacy-orders",
            json={
                "patient_id": "older_adult",
                "pharmacy_id": "pharm-carefirst",
                "medicines": ["Calcium + Vitamin D3"],
                "fulfillment": "delivery",
                "confirmed_by_user": True,
            },
        )
        self.assertEqual(r.status_code, 400)

    def test_olostep_validation_and_unconfigured_guard(self) -> None:
        r_bad_url = self.client.post(
            "/api/olostep/scrapes",
            json={"url_to_scrape": "ftp://example.com"},
        )
        self.assertEqual(r_bad_url.status_code, 422)

        with patch.object(main.config, "OLOSTEP_API_KEY", ""):
            r_unconf = self.client.post(
                "/api/olostep/scrapes",
                json={"url_to_scrape": "https://example.com"},
            )
            self.assertEqual(r_unconf.status_code, 503)

    def test_supabase_store_headers_and_mark_all_read(self) -> None:
        sb_new = SupabaseStore("https://example.supabase.co", "sb_secret_test_key")
        self.assertEqual(sb_new.headers["apikey"], "sb_secret_test_key")
        self.assertNotIn("Authorization", sb_new.headers)

        sb_legacy = SupabaseStore("https://example.supabase.co", "eyJ.legacy.jwt")
        self.assertEqual(sb_legacy.headers["Authorization"], "Bearer eyJ.legacy.jwt")

        with patch.object(
            sb_new, "_request", return_value=[{"id": "n1"}, {"id": "n2"}]
        ) as mock_req:
            count = sb_new.mark_all_notifications_read(role="family")
        self.assertEqual(count, 2)
        mock_req.assert_called_once_with(
            "PATCH",
            "notifications",
            params={"read": "eq.false", "target_role": "eq.family"},
            json_body={"read": True},
        )

    def test_store_method_parity(self) -> None:
        def public_methods(path: pathlib.Path, cls_name: str) -> set[str]:
            tree = ast.parse(path.read_text(encoding="utf-8"))
            for node in tree.body:
                if isinstance(node, ast.ClassDef) and node.name == cls_name:
                    return {
                        item.name
                        for item in node.body
                        if isinstance(item, ast.FunctionDef) and not item.name.startswith("_")
                    }
            raise AssertionError(f"{cls_name} not found in {path}")

        mem_methods = public_methods(BACKEND_DIR / "app" / "store.py", "CareCircleStore")
        sb_methods = public_methods(BACKEND_DIR / "app" / "supabase_store.py", "SupabaseStore")
        self.assertEqual(mem_methods, sb_methods)

    def test_medication_management_and_missed_alerts(self) -> None:
        meds = self.client.get("/api/medications?patient_id=older_adult").json()
        self.assertGreaterEqual(len(meds), 4)

        r_add = self.client.post(
            "/api/medications",
            json={
                "patient_id": "older_adult",
                "name": "Amlodipine 5 mg",
                "dosage": "1 tablet",
                "frequency": "Once daily",
                "schedule_time": "00:01",
                "schedule_label": "Morning",
                "purpose": "Blood pressure",
                "is_critical": True,
            },
        )
        self.assertEqual(r_add.status_code, 201)
        med_id = r_add.json()["id"]

        # Log as taken
        r_log = self.client.post(
            f"/api/medications/{med_id}/log",
            json={"status": "taken", "confirmed_by": "Asha Mehta"},
        )
        self.assertEqual(r_log.status_code, 200)
        self.assertEqual(r_log.json()["status"], "taken")

        # Add a second past-due critical med without logging -> check-missed notifies caregiver
        r_add2 = self.client.post(
            "/api/medications",
            json={
                "patient_id": "older_adult",
                "name": "Critical Morning Pill",
                "dosage": "1 pill",
                "frequency": "Once daily",
                "schedule_time": "00:01",
                "schedule_label": "Early Morning",
                "is_critical": True,
            },
        )
        self.assertEqual(r_add2.status_code, 201)

        r_missed = self.client.post("/api/medications/check-missed?patient_id=older_adult")
        self.assertEqual(r_missed.status_code, 200)
        self.assertGreaterEqual(len(r_missed.json()), 1)

        care_notifs = self.client.get("/api/notifications?role=caregiver").json()
        self.assertTrue(any("Missed critical medicine" in n["title"] for n in care_notifs))

        # Delete medication
        r_del = self.client.delete(f"/api/medications/{med_id}")
        self.assertEqual(r_del.status_code, 200)

    def test_appointments_crud_and_reminders(self) -> None:
        initial = self.client.get("/api/appointments?patient_id=older_adult").json()
        self.assertGreaterEqual(len(initial), 2)

        r_create = self.client.post(
            "/api/appointments",
            json={
                "patient_id": "older_adult",
                "doctor_name": "Dr. Kavita Rao",
                "specialty": "Ophthalmology",
                "clinic_name": "Vision Care Clinic",
                "appointment_date": "2026-12-25",
                "appointment_time": "11:15",
                "details": "Annual eye checkup",
            },
        )
        self.assertEqual(r_create.status_code, 201)
        appt_id = r_create.json()["id"]

        r_upd = self.client.patch(
            f"/api/appointments/{appt_id}",
            json={"status": "completed"},
        )
        self.assertEqual(r_upd.status_code, 200)
        self.assertEqual(r_upd.json()["status"], "completed")

        r_rem = self.client.post("/api/appointments/check-reminders?patient_id=older_adult")
        self.assertEqual(r_rem.status_code, 200)

        r_del = self.client.delete(f"/api/appointments/{appt_id}")
        self.assertEqual(r_del.status_code, 200)

    def test_ai_assistant_chat_hindi_and_escalation(self) -> None:
        with patch.object(main.config, "GEMINI_API_KEY", ""), patch.object(
            main.config, "OPENAI_API_KEY", ""
        ):
            r_med = self.client.post(
                "/api/assistant/chat",
                json={"message": "आज मुझे कौन सी दवाई लेनी है?", "language": "auto"},
            )
            self.assertEqual(r_med.status_code, 200)
            med_body = r_med.json()
            self.assertEqual(med_body["language_used"], "hi-IN")
            self.assertEqual(med_body["source"], "fallback")
            self.assertIn("Telmisartan", med_body["reply"])
            self.assertFalse(med_body["escalated"])

            r_appt = self.client.post(
                "/api/assistant/chat",
                json={"message": "मेरी अगली डॉक्टर की appointment कब है?", "language": "hi-IN"},
            )
            self.assertEqual(r_appt.status_code, 200)
            self.assertIn("Dr. Arvind Kulkarni", r_appt.json()["reply"])

            r_urgent = self.client.post(
                "/api/assistant/chat",
                json={"message": "मुझे बहुत ज्यादा चक्कर आ रहे हैं।", "language": "auto"},
            )
            self.assertEqual(r_urgent.status_code, 200)
            urg_body = r_urgent.json()
            self.assertTrue(urg_body["escalated"])
            self.assertTrue(urg_body["escalation_message"])

    def test_production_security_headers_and_dev_reset_guard(self) -> None:
        r_api = self.client.get("/api/profiles")
        self.assertEqual(r_api.status_code, 200)
        self.assertEqual(r_api.headers.get("x-content-type-options"), "nosniff")
        self.assertEqual(r_api.headers.get("x-frame-options"), "DENY")
        self.assertEqual(r_api.headers.get("cache-control"), "no-store")
        self.assertEqual(r_api.headers.get("referrer-policy"), "strict-origin-when-cross-origin")

        with patch.object(main.config, "IS_PRODUCTION", True):
            r_reset = self.client.post("/api/admin/reset-demo-data")
            self.assertEqual(r_reset.status_code, 403)

    def test_password_auth_register_login_and_logout(self) -> None:
        # Wrong credentials should fail with 401
        r_bad = self.client.post(
            "/api/auth/login",
            json={"username": "asha1", "password": "wrongpassword"},
        )
        self.assertEqual(r_bad.status_code, 401)

        # Register new user
        r_reg = self.client.post(
            "/api/auth/register",
            json={
                "username": "sunitajoshi1",
                "password": "securepassword123",
                "phone": "9999988888",
                "name": "Sunita Joshi",
                "role": "older_adult",
                "age": 70,
                "blood_group": "B+",
            },
        )
        self.assertEqual(r_reg.status_code, 201)
        session = r_reg.json()
        self.assertTrue(session["is_new_user"])
        self.assertEqual(session["user"]["name"], "Sunita Joshi")
        token = session["token"]
        new_user_id = session["user"]["id"]

        # Duplicate User ID should fail cleanly with 409
        r_dup = self.client.post(
            "/api/auth/register",
            json={
                "username": "sunitajoshi1",
                "password": "anotherpassword",
                "name": "Sunita Duplicate",
                "role": "older_adult",
            },
        )
        self.assertEqual(r_dup.status_code, 409)

        # Verify session token and initialized medical history
        r_me = self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        self.assertEqual(r_me.status_code, 200)
        self.assertEqual(r_me.json()["id"], new_user_id)

        r_med = self.client.get(f"/api/medical-history/{new_user_id}")
        self.assertEqual(r_med.status_code, 200)
        self.assertEqual(r_med.json()["blood_group"], "B+")

        # Logout invalidates token
        r_out = self.client.post("/api/auth/logout", headers={"Authorization": f"Bearer {token}"})
        self.assertEqual(r_out.status_code, 200)
        r_me_after = self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
        self.assertEqual(r_me_after.status_code, 401)

        # Login with seeded credentials (Asha Mehta)
        r_login = self.client.post(
            "/api/auth/login",
            json={"username": "asha1", "password": "asha1234"},
        )
        self.assertEqual(r_login.status_code, 200)
        self.assertEqual(r_login.json()["user"]["name"], "Asha Mehta")

    def test_auth_enforcement_and_role_guards(self) -> None:
        # Unauthenticated access to sensitive medical, medication, and Olostep routes must fail with 401
        self.assertEqual(self.anon_client.get("/api/medical-history/older_adult").status_code, 401)
        self.assertEqual(self.anon_client.get("/api/medications").status_code, 401)
        self.assertEqual(self.anon_client.get("/api/appointments").status_code, 401)
        self.assertEqual(
            self.anon_client.post(
                "/api/olostep/scrapes",
                json={"url_to_scrape": "https://example.com"},
            ).status_code,
            401,
        )

        # Older adult cannot add or delete prescribed medications (403 Forbidden)
        self.assertEqual(
            self.oa_client.delete("/api/medications/med-telmisartan").status_code,
            403,
        )
        self.assertEqual(
            self.oa_client.post(
                "/api/medications",
                json={
                    "patient_id": "older_adult",
                    "name": "Unauthorized Med",
                    "dosage": "1 pill",
                    "frequency": "Daily",
                    "schedule_time": "09:00",
                    "schedule_label": "Morning",
                },
            ).status_code,
            403,
        )

    def test_autonomous_coordination_and_decline_auto_escalation(self) -> None:
        # 1. Create a past-due critical medication -> automation run-checks auto-assigns caregiver
        r_med = self.client.post(
            "/api/medications",
            json={
                "patient_id": "older_adult",
                "name": "Auto-Detect Med",
                "dosage": "1 tablet",
                "frequency": "Once daily",
                "schedule_time": "00:01",
                "schedule_label": "Morning",
                "is_critical": True,
            },
        )
        self.assertEqual(r_med.status_code, 201)

        r_auto = self.client.post("/api/automation/run-checks?patient_id=older_adult")
        self.assertEqual(r_auto.status_code, 200)
        auto_body = r_auto.json()
        self.assertGreaterEqual(auto_body["missed_medications_detected"], 1)
        self.assertGreaterEqual(len(auto_body["auto_assigned_tasks"]), 1)

        task_id = auto_body["auto_assigned_tasks"][0]
        r_task = self.client.get(f"/api/requests/{task_id}")
        self.assertEqual(r_task.status_code, 200)
        self.assertEqual(r_task.json()["status"], "assigned")
        self.assertEqual(r_task.json()["assigned_to"], "Priya Sharma")

        # 2. Caregiver declines urgent task -> automatically escalates to authorised family/backup contact
        r_decline = self.client.patch(
            f"/api/requests/{task_id}/status",
            json={
                "action": "reject",
                "actor_name": "Priya Sharma",
                "actor_role": "caregiver",
                "note": "Unavailable right now",
            },
        )
        self.assertEqual(r_decline.status_code, 200)
        self.assertEqual(r_decline.json()["status"], "escalated")
        self.assertTrue(r_decline.json()["escalated_to"])

        # 3. 1-Tap SOS creates an Urgent task auto-assigned to caregiver
        r_sos = self.oa_client.post("/api/emergency/sos?patient_id=older_adult")
        self.assertEqual(r_sos.status_code, 201)
        self.assertEqual(r_sos.json()["urgency"], "Urgent")
        self.assertEqual(r_sos.json()["status"], "assigned")

    def test_bootstrap_endpoint_auth_and_payload(self) -> None:
        self.assertEqual(self.anon_client.get("/api/bootstrap").status_code, 401)
        # Older adult cannot bootstrap another patient's data
        self.assertEqual(self.oa_client.get("/api/bootstrap?patient_id=other_patient").status_code, 403)

        r = self.client.get("/api/bootstrap?patient_id=older_adult")
        self.assertEqual(r.status_code, 200)
        body = r.json()
        for key in (
            "profiles",
            "medical",
            "requests",
            "authorised_people",
            "check_ins",
            "pharmacies",
            "pharmacy_orders",
            "medications",
            "medication_logs",
            "appointments",
            "notifications_by_role",
        ):
            self.assertIn(key, body)
        self.assertIn("older_adult", body["notifications_by_role"])
        self.assertIn("family", body["notifications_by_role"])
        self.assertIn("caregiver", body["notifications_by_role"])


if __name__ == "__main__":
    unittest.main()
