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
from .models import AnalyzeRequestInput, AnalyzeRequestResult, UrgencyLevel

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

    try:
        if try_gemini:
            parsed = await _call_gemini(user_prompt)
            source_used = "gemini"
        elif try_openai:
            parsed = await _call_openai(user_prompt)
            source_used = "openai"
    except Exception:
        # Never break the user flow if an API key is invalid, offline, or rate-limited
        return _fallback_analyze(payload)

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
