import asyncio
import json
import logging
from decimal import Decimal, InvalidOperation
from typing import Any

import httpx

from .config import get_settings
from .models import EventMarket, PolymarketEvent

logger = logging.getLogger(__name__)


def decimal_value(value: Any) -> Decimal | None:
    if value is None or value == "":
        return None

    try:
        result = Decimal(str(value))
        return result if result.is_finite() else None
    except (InvalidOperation, ValueError):
        return None


def json_list(value: Any) -> list:
    if isinstance(value, list):
        return value

    if isinstance(value, str):
        try:
            parsed = json.loads(value)
            return parsed if isinstance(parsed, list) else []
        except json.JSONDecodeError:
            return []

    return []


def convert_event(raw: dict) -> PolymarketEvent:
    markets: list[EventMarket] = []

    for market in raw.get("markets") or []:
        if not isinstance(market, dict):
            continue

        if (
            market.get("closed") is True
            or market.get("active") is False
            or market.get("archived") is True
        ):
            continue

        question = str(market.get("question") or "Untitled market")

        markets.append(
            EventMarket(
                id=str(market["id"]),
                question=question,
                label=str(market.get("groupItemTitle") or question),
                outcomes=[
                    str(value)
                    for value in json_list(market.get("outcomes"))
                ],
                asset_ids=[
                    str(value)
                    for value in json_list(market.get("clobTokenIds"))
                ],
                outcome_prices=[
                    decimal_value(value)
                    for value in json_list(market.get("outcomePrices"))
                ],
                volume=decimal_value(
                    market.get("volumeNum")
                    if market.get("volumeNum") is not None
                    else market.get("volume")
                ),
                volume_24hr=decimal_value(market.get("volume24hr")),
            )
        )

    return PolymarketEvent(
        id=str(raw["id"]),
        title=str(raw.get("title") or "Untitled event"),
        slug=str(raw.get("slug") or ""),
        volume=decimal_value(raw.get("volume")),
        volume_24hr=decimal_value(raw.get("volume24hr")),
        markets=markets,
    )


async def get_json(
    client: httpx.AsyncClient,
    path: str,
    params: dict | None = None,
) -> Any:
    url = f"{get_settings()['gamma_url']}{path}"

    for attempt in range(4):
        try:
            response = await client.get(url, params=params)

            if response.status_code == 429 or response.status_code >= 500:
                response.raise_for_status()

            if response.is_error:
                logger.error(
                    "Gamma request failed: %s %s",
                    response.url,
                    response.text[:1000],
                )

            response.raise_for_status()
            return response.json()

        except (httpx.TransportError, httpx.HTTPStatusError) as error:
            retryable = (
                isinstance(error, httpx.TransportError)
                or error.response.status_code == 429
                or error.response.status_code >= 500
            )

            if not retryable or attempt == 3:
                raise

            await asyncio.sleep(2 ** attempt)

    raise RuntimeError("Gamma request exhausted retries")


async def load_active_events(
    client: httpx.AsyncClient,
) -> list[PolymarketEvent]:
    events: dict[str, PolymarketEvent] = {}
    cursor: str | None = None
    seen_cursors: set[str] = set()
    page = 0

    while True:
        params: dict[str, str | int] = {
            "closed": "false",
            "limit": get_settings()["events_page_size"],
        }

        if cursor:
            params["after_cursor"] = cursor

        payload = await get_json(client, "/events/keyset", params)

        if not isinstance(payload, dict) or not isinstance(
            payload.get("events"), list
        ):
            raise RuntimeError(
                "Unexpected /events/keyset response; expected "
                "{events: [...], next_cursor: ...}"
            )

        for raw in payload["events"]:
            if (
                raw.get("active") is not True
                or raw.get("closed") is True
                or raw.get("archived") is True
            ):
                continue

            event = convert_event(raw)
            events[event.id] = event

        page += 1
        logger.info(
            "Catalog page %d: %d active events loaded",
            page,
            len(events),
        )

        next_cursor = payload.get("next_cursor")

        if not next_cursor:
            break

        if next_cursor in seen_cursors:
            raise RuntimeError("Gamma returned a repeated pagination cursor")

        seen_cursors.add(next_cursor)
        cursor = next_cursor

    return sorted(events.values(), key=lambda event: event.title.casefold())


async def fetch_event(
    client: httpx.AsyncClient,
    event_id: str,
) -> PolymarketEvent:
    payload = await get_json(client, f"/events/{event_id}")

    if not isinstance(payload, dict):
        raise RuntimeError("Unexpected event-detail response")

    return convert_event(payload)