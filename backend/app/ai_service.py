"""
AI request analyzer for The Care Circle.

Supports Gemini and OpenAI via httpx when configured in backend/.env, and falls
back safely to a deterministic rule-based parser so the core demo scenario
("I need an auto to go to the hospital.") always works reliably.
"""

import json
import re
from typing import Any

import httpx

from . import config
from .models import (
    AnalyzeRequestInput,
    AnalyzeRequestResult,
    Appointment,
    AssistantChatInput,
    AssistantChatResult,
    AuthorisedPerson,
    MedicalHistory,
    MedicationWithStatus,
    UrgencyLevel,
)

BOOKING_DISCLAIMER = (
    "Note: The Care Circle coordinates help with your family and caregivers. "
    "It does not automatically book an Ola, Uber, or Rapido ride."
)

SYSTEM_PROMPT = """You are a calm, respectful family care assistant for an older adult.
Extract structured details from their help request. Return ONLY valid JSON with these exact keys:
{
  "intent": "transport_assistance | medicine_assistance | grocery_assistance | home_help | medical_emergency | check_in | general_help",
  "category": "Transport | Medicines | Groceries | Home Help | Emergency | Check-in | General Help",
  "description": "short clear description",
  "destination": string or null,
  "preferred_time": string or null,
  "urgency": "Normal | Important | Urgent",
  "missing_fields": ["destination" and/or "preferred_time" if not clearly specified],
  "clarification_questions": ["polite simple question for each missing field"],
  "ready_to_confirm": boolean (true only when missing_fields is empty),
  "confirmation_summary": "plain English summary asking the older adult to confirm before saving"
}
Rules:
- If the user says "go to the hospital" without naming WHICH hospital, treat "destination" as null and ask which hospital.
- If no time is given, treat "preferred_time" as null and ask what time they need help.
- Never claim a ride is booked or a task is completed.
"""


def _extract_json_object(raw: str) -> dict[str, Any]:
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return json.loads(cleaned)


async def _call_gemini(user_prompt: str) -> dict[str, Any]:
    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{config.GEMINI_MODEL}:generateContent"
    )
    payload = {
        "contents": [{"parts": [{"text": f"{SYSTEM_PROMPT}\n\nUser request:\n{user_prompt}"}]}],
        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.1},
    }
    async with httpx.AsyncClient(timeout=12.0) as client:
        response = await client.post(
            url,
            params={"key": config.GEMINI_API_KEY},
            json=payload,
        )
        response.raise_for_status()
        data = response.json()
        text = data["candidates"][0]["content"]["parts"][0]["text"]
        return _extract_json_object(text)


async def _call_openai(user_prompt: str) -> dict[str, Any]:
    url = "https://api.openai.com/v1/chat/completions"
    headers = {
        "Authorization": f"Bearer {config.OPENAI_API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": config.OPENAI_MODEL,
        "temperature": 0.1,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_prompt},
        ],
    }
    async with httpx.AsyncClient(timeout=12.0) as client:
        response = await client.post(url, headers=headers, json=payload)
        response.raise_for_status()
        data = response.json()
        text = data["choices"][0]["message"]["content"]
        return _extract_json_object(text)


def _normalize_urgency(value: Any, fallback: UrgencyLevel) -> UrgencyLevel:
    raw = str(value or "").strip().capitalize()
    if raw in ("Normal", "Important", "Urgent"):
        return raw  # type: ignore[return-value]
    return fallback


def _fallback_analyze(payload: AnalyzeRequestInput) -> AnalyzeRequestResult:
    text = payload.text.strip()
    lower = text.lower()
    preferred = (payload.preferred_category or "").strip()

    is_emergency = any(
        word in lower for word in ("chest pain", "can't breathe", "fall", "fell", "emergency")
    )
    is_transport = preferred.lower() == "transport" or any(
        word in lower for word in ("auto", "rickshaw", "cab", "taxi", "ride", "hospital", "clinic")
    )
    is_medicine = preferred.lower() == "medicines" or any(
        word in lower for word in ("medicine", "tablet", "pharmacy", "pill", "prescription")
    )
    is_grocery = preferred.lower() == "groceries" or any(
        word in lower for word in ("grocery", "groceries", "milk", "vegetable", "vegetables", "shop")
    )
    is_home = preferred.lower() == "home help" or any(
        word in lower for word in ("home", "clean", "lift", "help me stand", "water")
    )

    if is_emergency:
        intent, category, urgency = "medical_emergency", "Emergency", "Urgent"
    elif is_transport:
        intent, category, urgency = "transport_assistance", "Transport", "Important"
    elif is_medicine:
        intent, category, urgency = "medicine_assistance", "Medicines", "Important"
    elif is_grocery:
        intent, category, urgency = "grocery_assistance", "Groceries", "Normal"
    elif is_home:
        intent, category, urgency = "home_help", "Home Help", "Normal"
    else:
        intent, category, urgency = "general_help", preferred or "General Help", "Normal"

    if "urgent" in lower or "immediately" in lower or "right now" in lower:
        urgency = "Urgent"

    # Extract destination
    destination = payload.known_destination.strip() if payload.known_destination else None
    if not destination:
        if "city hospital" in lower:
            destination = "City Hospital"
        elif "apollo" in lower:
            destination = "Apollo Pharmacy"
        elif "home" in lower and not is_transport:
            destination = "Home"

    # Extract preferred time
    preferred_time = payload.known_time.strip() if payload.known_time else None
    if not preferred_time:
        time_match = re.search(r"\b(\d{1,2}(?::\d{2})?\s*(?:am|pm))\b", lower)
        if time_match:
            preferred_time = time_match.group(1).upper()
        elif "right now" in lower or "immediately" in lower:
            preferred_time = "As soon as possible"

    missing_fields: list[str] = []
    questions: list[str] = []

    if is_transport and not destination:
        missing_fields.append("destination")
        questions.append("Which hospital or place would you like to go to?")
    elif not is_transport and not destination:
        missing_fields.append("destination")
        questions.append("Where do you need this help (for example, Home or a pharmacy name)?")

    if not preferred_time:
        missing_fields.append("preferred_time")
        questions.append("What time would you like help?")

    ready = len(missing_fields) == 0
    if ready:
        summary = (
            f"Please confirm: {category} request — \"{text}\" "
            f"at {destination}, scheduled for {preferred_time} (Priority: {urgency})."
        )
    else:
        summary = (
            f"I understood this as a {category} request. "
            "Please answer the question(s) above so I can confirm your details before sending."
        )

    return AnalyzeRequestResult(
        intent=intent,
        category=category,
        description=text,
        destination=destination,
        preferred_time=preferred_time,
        urgency=urgency,
        missing_fields=missing_fields,
        clarification_questions=questions,
        ready_to_confirm=ready,
        confirmation_summary=summary,
        source="fallback",
        booking_disclaimer=BOOKING_DISCLAIMER,
    )


async def analyze_request(payload: AnalyzeRequestInput) -> AnalyzeRequestResult:
    """Try configured LLM provider first, otherwise safely return rule-based result."""
    user_prompt = (
        f"Message: {payload.text}\n"
        f"Preferred category hint: {payload.preferred_category or 'none'}\n"
        f"Already provided destination: {payload.known_destination or 'none'}\n"
        f"Already provided time: {payload.known_time or 'none'}"
    )

    provider = config.AI_PROVIDER
    try_gemini = provider in ("auto", "gemini") and bool(config.GEMINI_API_KEY)
    try_openai = provider in ("auto", "openai") and bool(config.OPENAI_API_KEY)

    if provider == "fallback" or (not try_gemini and not try_openai):
        return _fallback_analyze(payload)

    source_used: str = "fallback"
    parsed: dict[str, Any] | None = None

    if try_gemini:
        try:
            parsed = await _call_gemini(user_prompt)
            source_used = "gemini"
        except Exception:
            parsed = None

    if not parsed and try_openai:
        try:
            parsed = await _call_openai(user_prompt)
            source_used = "openai"
        except Exception:
            parsed = None

    if not parsed:
        return _fallback_analyze(payload)

    missing = [str(x) for x in parsed.get("missing_fields", []) if str(x).strip()]
    questions = [str(x) for x in parsed.get("clarification_questions", []) if str(x).strip()]
    destination = parsed.get("destination") or payload.known_destination
    preferred_time = parsed.get("preferred_time") or payload.known_time

    return AnalyzeRequestResult(
        intent=str(parsed.get("intent") or "general_help"),
        category=str(parsed.get("category") or payload.preferred_category or "General Help"),
        description=str(parsed.get("description") or payload.text),
        destination=str(destination).strip() if destination else None,
        preferred_time=str(preferred_time).strip() if preferred_time else None,
        urgency=_normalize_urgency(parsed.get("urgency"), "Normal"),
        missing_fields=missing,
        clarification_questions=questions,
        ready_to_confirm=bool(parsed.get("ready_to_confirm")) and len(missing) == 0,
        confirmation_summary=str(
            parsed.get("confirmation_summary")
            or f"Please confirm your {parsed.get('category', 'help')} request."
        ),
        source=source_used,  # type: ignore[arg-type]
        booking_disclaimer=BOOKING_DISCLAIMER,
    )


# -------------------- Phase 2: Grounded Conversational AI Care Assistant --------------------
ASSISTANT_SAFETY_NOTE_EN = (
    "Care Circle AI provides routine care reminders from your verified records. "
    "It is not a doctor and does not diagnose or prescribe."
)
ASSISTANT_SAFETY_NOTE_HI = (
    "Care Circle AI केवल आपके सत्यापित रिकॉर्ड से दैनिक देखभाल की जानकारी देता है। "
    "यह डॉक्टर नहीं है और न ही बीमारी की जांच या दवाई बदलने की सलाह देता है।"
)

URGENT_SYMPTOM_KEYWORDS = (
    "chest pain",
    "can't breathe",
    "cannot breathe",
    "difficulty breathing",
    "dizzy",
    "dizziness",
    "faint",
    "fell",
    "fall",
    "unconscious",
    "bleeding",
    "चक्कर",
    "सीने में दर्द",
    "सांस",
    "बेहोश",
    "गिर",
    "बहुत दर्द",
    "घबराहट",
)


def _detect_language(message: str, requested: str) -> str:
    if requested in ("hi-IN", "en-IN"):
        return requested
    # Detect Devanagari script (U+0900–U+097F)
    if re.search(r"[\u0900-\u097F]", message):
        return "hi-IN"
    return "en-IN"


def _has_urgent_symptom(message: str) -> bool:
    lower = message.lower()
    return any(kw in lower for kw in URGENT_SYMPTOM_KEYWORDS)


def _build_patient_context(
    medical: MedicalHistory | None,
    medications: list[MedicationWithStatus],
    appointments: list[Appointment],
    authorised_people: list[AuthorisedPerson],
) -> str:
    lines: list[str] = []
    if medical:
        lines.append(
            f"Patient: {medical.patient_name}, Age: {medical.age}, Blood Group: {medical.blood_group}, "
            f"Primary Doctor: {medical.primary_doctor} ({medical.clinic_name}, Phone: {medical.doctor_phone})"
        )
        lines.append("Allergies: " + (", ".join(medical.allergies) if medical.allergies else "None recorded"))
        cond_str = ", ".join(f"{c.name} (since {c.since}: {c.note})" for c in medical.conditions)
        lines.append("Medical Conditions: " + (cond_str or "None recorded"))
    if medications:
        med_lines = [
            f"- {m.name} | Dosage: {m.dosage} | Time: {m.schedule_time} ({m.schedule_label}) | "
            f"Purpose: {m.purpose} | Today status: {m.today_status}"
            for m in medications
        ]
        lines.append("Prescribed Medications (Today):\n" + "\n".join(med_lines))
    else:
        lines.append("Prescribed Medications: None recorded.")

    upcoming = [a for a in appointments if a.status == "upcoming"]
    if upcoming:
        appt_lines = [
            f"- {a.doctor_name} ({a.specialty}) at {a.clinic_name} on {a.appointment_date} at {a.appointment_time}: {a.details}"
            for a in upcoming
        ]
        lines.append("Upcoming Appointments:\n" + "\n".join(appt_lines))
    else:
        lines.append("Upcoming Appointments: None scheduled.")

    if authorised_people:
        contacts = ", ".join(f"{p.name} ({p.relation}, {p.phone})" for p in authorised_people)
        lines.append(f"Authorised Family & Caregivers: {contacts}")
    return "\n".join(lines)


def _trigger_caregiver_escalation(
    data_store: Any,
    patient_id: str,
    patient_name: str,
    user_message: str,
    lang: str,
) -> str:
    from .automation import create_and_assign_care_task

    msg = (
        f"{patient_name} reported a concerning symptom in AI Care Assistant: \"{user_message[:180]}\". "
        "Please check on them immediately."
    )
    req = create_and_assign_care_task(
        data_store=data_store,
        patient_id=patient_id,
        category="Emergency",
        title=f"Urgent symptom check: {patient_name}",
        details=msg,
        destination="Home",
        preferred_time="Immediately",
        urgency="Urgent",
    )
    data_store.add_notification(
        target_role="family",
        request_id=req.id,
        severity="urgent",
        title="Urgent symptom alert from Care Circle AI",
        message=f"[Simulated Alert] {msg} Assigned to {req.assigned_to}.",
    )
    if lang == "hi-IN":
        return f"आपके देखभालकर्ता ({req.assigned_to}) और परिवार को तुरंत अलर्ट भेज दिया गया है।"
    return f"An urgent alert has been sent to {req.assigned_to} and your family."


def _fallback_assistant_chat(
    payload: AssistantChatInput,
    lang: str,
    medical: MedicalHistory | None,
    medications: list[MedicationWithStatus],
    appointments: list[Appointment],
    authorised_people: list[AuthorisedPerson],
    escalated: bool,
    escalation_msg: str | None,
) -> AssistantChatResult:
    lower = payload.message.lower()
    patient_name = medical.patient_name if medical else "Asha Mehta"
    safety_note = ASSISTANT_SAFETY_NOTE_HI if lang == "hi-IN" else ASSISTANT_SAFETY_NOTE_EN

    if escalated:
        doctor_info = (
            f"{medical.primary_doctor} ({medical.doctor_phone})"
            if medical
            else "your primary doctor"
        )
        primary_contact = next((p for p in authorised_people if p.primary), None)
        contact_str = (
            f"{primary_contact.name} ({primary_contact.phone})"
            if primary_contact
            else "your family caregiver"
        )
        if lang == "hi-IN":
            reply = (
                f"कृपया तुरंत बैठ जाएं या आराम से लेट जाएं। आपके लक्षण गंभीर हो सकते हैं, इसलिए तुरंत डॉक्टर या परिवार से संपर्क करें।\n\n"
                f"• {escalation_msg}\n"
                f"• प्राथमिक संपर्क: {contact_str}\n"
                f"• डॉक्टर: {doctor_info}\n"
                "• आपातकाल में तुरंत 112 या एम्बुलेंस (108) पर कॉल करें।"
            )
        else:
            reply = (
                "Please sit or lie down safely right away. Because this symptom may need prompt medical attention, "
                "please contact your doctor or family immediately.\n\n"
                f"• {escalation_msg}\n"
                f"• Primary contact: {contact_str}\n"
                f"• Doctor: {doctor_info}\n"
                "• In an emergency, call 112 or 108 immediately."
            )
        return AssistantChatResult(
            reply=reply,
            language_used=lang,  # type: ignore[arg-type]
            source="fallback",
            escalated=True,
            escalation_message=escalation_msg,
            suggested_tab="home",
            safety_note=safety_note,
        )

    is_med_query = any(
        w in lower for w in ("दवा", "दवाई", "medicine", "medicines", "tablet", "pill", "dose", "medication")
    )
    is_appt_query = any(
        w in lower for w in ("appointment", "doctor", "डॉक्टर", "अपॉइंटमेंट", "visit", "clinic")
    )
    is_history_query = any(
        w in lower for w in ("allergy", "allergies", "एलर्जी", "condition", "बीमारी", "medical", "history", "blood")
    )

    if is_med_query:
        if not medications:
            reply = (
                "आपके रिकॉर्ड में अभी कोई निर्धारित दवाई दर्ज नहीं है।"
                if lang == "hi-IN"
                else "There are no prescribed medications recorded in your profile yet."
            )
        elif lang == "hi-IN":
            lines = []
            for m in medications:
                status_hi = "ली जा चुकी है" if m.today_status == "taken" else "बाकी है"
                lines.append(f"• {m.name} ({m.dosage}) — {m.schedule_time} ({m.schedule_label}) [{status_hi}]")
            reply = f"{patient_name} जी, आज की आपकी निर्धारित दवाइयां:\n" + "\n".join(lines)
        else:
            lines = [
                f"• {m.name} ({m.dosage}) — {m.schedule_time} ({m.schedule_label}) [{m.today_status}]"
                for m in medications
            ]
            reply = f"Here is today's prescribed medication schedule for {patient_name}:\n" + "\n".join(lines)
        return AssistantChatResult(
            reply=reply,
            language_used=lang,  # type: ignore[arg-type]
            source="fallback",
            suggested_tab="medications",
            safety_note=safety_note,
        )

    if is_appt_query:
        upcoming = [a for a in appointments if a.status == "upcoming"]
        if not upcoming:
            reply = (
                "आपके रिकॉर्ड में अभी कोई आगामी डॉक्टर अपॉइंटमेंट दर्ज नहीं है।"
                if lang == "hi-IN"
                else "You have no upcoming doctor appointments recorded right now."
            )
        elif lang == "hi-IN":
            nxt = upcoming[0]
            reply = (
                f"आपकी अगली डॉक्टर अपॉइंटमेंट {nxt.doctor_name} ({nxt.clinic_name}) के साथ "
                f"{nxt.appointment_date} को {nxt.appointment_time} बजे है।\n"
                f"विवरण: {nxt.details or 'नियमित जांच'}"
            )
        else:
            nxt = upcoming[0]
            reply = (
                f"Your next appointment is with {nxt.doctor_name} at {nxt.clinic_name} on "
                f"{nxt.appointment_date} at {nxt.appointment_time}.\n"
                f"Details: {nxt.details or 'Routine consultation'}"
            )
        return AssistantChatResult(
            reply=reply,
            language_used=lang,  # type: ignore[arg-type]
            source="fallback",
            suggested_tab="appointments",
            safety_note=safety_note,
        )

    if is_history_query and medical:
        allergies_str = ", ".join(medical.allergies) if medical.allergies else "None"
        cond_str = ", ".join(c.name for c in medical.conditions) if medical.conditions else "None"
        if lang == "hi-IN":
            reply = (
                f"{medical.patient_name} जी (उम्र {medical.age}, ब्लड ग्रुप {medical.blood_group}):\n"
                f"• मुख्य डॉक्टर: {medical.primary_doctor} ({medical.doctor_phone})\n"
                f"• एलर्जी: {allergies_str}\n"
                f"• दर्ज स्थितियां: {cond_str}"
            )
        else:
            reply = (
                f"Verified medical summary for {medical.patient_name} (Age {medical.age}, Blood Group {medical.blood_group}):\n"
                f"• Primary Doctor: {medical.primary_doctor} ({medical.doctor_phone})\n"
                f"• Allergies: {allergies_str}\n"
                f"• Conditions: {cond_str}"
            )
        return AssistantChatResult(
            reply=reply,
            language_used=lang,  # type: ignore[arg-type]
            source="fallback",
            suggested_tab="home",
            safety_note=safety_note,
        )

    if lang == "hi-IN":
        reply = (
            "नमस्ते! मैं Care Circle सहायक हूँ। आप मुझसे पूछ सकते हैं:\n"
            "• \"आज मुझे कौन सी दवाई लेनी है?\"\n"
            "• \"मेरी अगली डॉक्टर की appointment कब है?\"\n"
            "• \"मेरी एलर्जी और मेडिकल जानकारी दिखाएं\"\n"
            "अगर आपको कोई परेशानी या चक्कर आ रहे हैं, तो तुरंत बताएं।"
        )
    else:
        reply = (
            "Hello! I am your Care Circle assistant. You can ask me:\n"
            "• \"Which medicines do I need to take today?\"\n"
            "• \"When is my next doctor appointment?\"\n"
            "• \"What are my allergies and primary doctor details?\"\n"
            "If you feel unwell or dizzy, tell me right away so I can alert your caregiver."
        )
    return AssistantChatResult(
        reply=reply,
        language_used=lang,  # type: ignore[arg-type]
        source="fallback",
        suggested_tab=None,
        safety_note=safety_note,
    )


async def chat_with_assistant(
    payload: AssistantChatInput,
    data_store: Any,
) -> AssistantChatResult:
    """Grounded conversational AI Care Assistant with medical safety & caregiver escalation."""
    lang = _detect_language(payload.message, payload.language)
    medical = data_store.get_medical_history(payload.patient_id)
    medications = data_store.list_medications(patient_id=payload.patient_id)
    appointments = data_store.list_appointments(patient_id=payload.patient_id)
    authorised_people = data_store.list_authorised_people()

    escalated = False
    escalation_msg: str | None = None
    if _has_urgent_symptom(payload.message):
        escalated = True
        escalation_msg = _trigger_caregiver_escalation(
            data_store,
            payload.patient_id,
            medical.patient_name if medical else "Asha Mehta",
            payload.message,
            lang,
        )

    provider = config.AI_PROVIDER
    try_gemini = provider in ("auto", "gemini") and bool(config.GEMINI_API_KEY)
    try_openai = provider in ("auto", "openai") and bool(config.OPENAI_API_KEY)

    if provider == "fallback" or (not try_gemini and not try_openai):
        return _fallback_assistant_chat(
            payload, lang, medical, medications, appointments, authorised_people, escalated, escalation_msg
        )

    context_block = _build_patient_context(medical, medications, appointments, authorised_people)
    target_lang_label = "Hindi (Devanagari script, warm respectful 'आप')" if lang == "hi-IN" else "clear, simple English"
    chat_system = (
        "You are Care Circle, a warm, nurse-like routine care assistant for an older adult.\n"
        f"Respond in {target_lang_label}.\n"
        "STRICT SAFETY RULES:\n"
        "1. Answer ONLY using the verified patient records below. NEVER invent medical history, dosages, or diagnoses.\n"
        "2. NEVER prescribe or modify medications.\n"
        "3. If information is missing from the records, clearly say it is not recorded.\n"
        "4. If the user reports concerning symptoms (dizziness, chest pain, breathlessness, falls), "
        "urge immediate medical attention / contacting their doctor or 112/108.\n"
        f"\nVERIFIED PATIENT RECORDS:\n{context_block}\n"
        f"\nCaregiver escalation already triggered: {escalated}."
    )

    reply_text: str | None = None
    source_used: str = "fallback"

    if try_gemini:
        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{config.GEMINI_MODEL}:generateContent"
            history_text = "\n".join(f"{h.role}: {h.content}" for h in payload.history[-6:])
            prompt = f"{chat_system}\n\nRecent conversation:\n{history_text}\n\nUser: {payload.message}"
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    url,
                    params={"key": config.GEMINI_API_KEY},
                    json={"contents": [{"parts": [{"text": prompt}]}], "generationConfig": {"temperature": 0.2}},
                )
                resp.raise_for_status()
                reply_text = resp.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                source_used = "gemini"
        except Exception:
            reply_text = None

    if not reply_text and try_openai:
        try:
            messages = [{"role": "system", "content": chat_system}]
            for h in payload.history[-6:]:
                messages.append({"role": h.role, "content": h.content})
            messages.append({"role": "user", "content": payload.message})
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {config.OPENAI_API_KEY}", "Content-Type": "application/json"},
                    json={"model": config.OPENAI_MODEL, "temperature": 0.2, "messages": messages},
                )
                resp.raise_for_status()
                reply_text = resp.json()["choices"][0]["message"]["content"].strip()
                source_used = "openai"
        except Exception:
            reply_text = None

    if not reply_text:
        return _fallback_assistant_chat(
            payload, lang, medical, medications, appointments, authorised_people, escalated, escalation_msg
        )

    safety_note = ASSISTANT_SAFETY_NOTE_HI if lang == "hi-IN" else ASSISTANT_SAFETY_NOTE_EN
    return AssistantChatResult(
        reply=reply_text,
        language_used=lang,  # type: ignore[arg-type]
        source=source_used,  # type: ignore[arg-type]
        escalated=escalated,
        escalation_message=escalation_msg,
        suggested_tab=None,
        safety_note=safety_note,
    )
