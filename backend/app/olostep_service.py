"""Server-side client for the Olostep Web Data API (https://api.olostep.com/v1).

Reads OLOSTEP_API_KEY exclusively from backend environment configuration.
Never expose this key to browser/frontend code or include it in error messages.
"""

import json
from typing import Any

import httpx

from . import config

DEFAULT_TIMEOUT_SECONDS = 60.0


class OlostepNotConfiguredError(RuntimeError):
    """Raised when OLOSTEP_API_KEY is not configured on the server."""


def _auth_headers() -> dict[str, str]:
    if not config.OLOSTEP_API_KEY:
        raise OlostepNotConfiguredError(
            "OLOSTEP_API_KEY is not configured. Set it in backend/.env."
        )
    return {
        "Authorization": f"Bearer {config.OLOSTEP_API_KEY}",
        "Content-Type": "application/json",
    }


def parse_json_content(raw_json_content: Any) -> Any:
    """Parse Olostep's stringified json_content when present."""
    if raw_json_content is None:
        return None
    if isinstance(raw_json_content, str):
        stripped = raw_json_content.strip()
        if not stripped:
            return None
        return json.loads(stripped)
    return raw_json_content


async def create_scrape(
    url_to_scrape: str,
    formats: list[str] | None = None,
) -> dict[str, Any]:
    """Create a synchronous scrape via POST /v1/scrapes."""
    payload: dict[str, Any] = {"url_to_scrape": url_to_scrape}
    if formats:
        payload["formats"] = formats

    async with httpx.AsyncClient(
        base_url=config.OLOSTEP_BASE_URL,
        timeout=DEFAULT_TIMEOUT_SECONDS,
    ) as client:
        response = await client.post(
            "/scrapes",
            headers=_auth_headers(),
            json=payload,
        )
        response.raise_for_status()
        data: dict[str, Any] = response.json()

    # Keep the real API response intact; also parse stringified json_content if present.
    result = data.get("result")
    if isinstance(result, dict) and isinstance(result.get("json_content"), str):
        try:
            data["parsed_json_content"] = parse_json_content(result["json_content"])
        except json.JSONDecodeError:
            pass

    return data


async def get_scrape(scrape_id: str) -> dict[str, Any]:
    """Fetch a scrape by ID via GET /v1/scrapes/{scrape_id}."""
    async with httpx.AsyncClient(
        base_url=config.OLOSTEP_BASE_URL,
        timeout=DEFAULT_TIMEOUT_SECONDS,
    ) as client:
        response = await client.get(
            f"/scrapes/{scrape_id}",
            headers=_auth_headers(),
        )
        response.raise_for_status()
        return response.json()


async def retrieve_content(
    retrieve_id: str,
    formats: list[str] | None = None,
) -> dict[str, Any]:
    """Retrieve stored scrape/batch/crawl content via GET /v1/retrieve."""
    params: list[tuple[str, str]] = [("retrieve_id", retrieve_id)]
    if formats:
        for fmt in formats:
            params.append(("formats", fmt))

    async with httpx.AsyncClient(
        base_url=config.OLOSTEP_BASE_URL,
        timeout=DEFAULT_TIMEOUT_SECONDS,
    ) as client:
        response = await client.get(
            "/retrieve",
            headers=_auth_headers(),
            params=params,
        )
        response.raise_for_status()
        return response.json()
