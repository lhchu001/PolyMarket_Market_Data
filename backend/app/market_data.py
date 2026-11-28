import logging
import math
from decimal import Decimal, InvalidOperation
from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException, Path, Query, Request

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/tokens", tags=["Token market data"])

CLOB_URL = "https://clob.polymarket.com"
DATA_URL = "https://data-api.polymarket.com"

HistoryInterval = Literal["1h", "6h", "1d", "1w", "1m", "max"]


async def upstream_json(
    request: Request,
    url: str,
    params: dict,
):
    client: httpx.AsyncClient = request.app.state.gamma_client

    try:
        response = await client.get(url, params=params)
        response.raise_for_status()
        return response.json()

    except httpx.HTTPStatusError as error:
        status = error.response.status_code

        logger.warning(
            "Market-data HTTP error: %s %s %s",
            status,
            error.request.url,
            error.response.text[:500],
        )

        if status == 404:
            raise HTTPException(
                status_code=404,
                detail="No market data is available for this outcome.",
            ) from error

        if status == 429:
            raise HTTPException(
                status_code=503,
                detail="Polymarket rate limit reached. Try again shortly.",
            ) from error

        raise HTTPException(
            status_code=502,
            detail=f"Polymarket returned HTTP {status}.",
        ) from error

    except (httpx.RequestError, ValueError) as error:
        logger.warning("Market-data request failed: %s", error)

        raise HTTPException(
            status_code=502,
            detail="Could not retrieve Polymarket market data.",
        ) from error


def normalize_levels(raw: object, descending: bool) -> list[dict]:
    if not isinstance(raw, list):
        raise HTTPException(502, "Unexpected order-book response.")

    # Aggregate duplicate price levels if the source contains any.
    levels: dict[Decimal, Decimal] = {}

    for item in raw:
        if not isinstance(item, dict):
            continue

        try:
            price = Decimal(str(item["price"]))
            size = Decimal(str(item["size"]))
        except (KeyError, InvalidOperation, TypeError, ValueError):
            continue

        if (
            not price.is_finite()
            or not size.is_finite()
            or price < 0
            or price > 1
            or size <= 0
        ):
            continue

        levels[price] = levels.get(price, Decimal("0")) + size

    return [
        {"price": str(price), "size": str(levels[price])}
        for price in sorted(levels, reverse=descending)
    ]


@router.get("/{token_id}/book")
async def token_book(
    request: Request,
    token_id: str = Path(pattern=r"^[0-9]+$", max_length=100),
):
    payload = await upstream_json(
        request,
        f"{CLOB_URL}/book",
        {"token_id": token_id},
    )

    if not isinstance(payload, dict):
        raise HTTPException(502, "Unexpected order-book response.")

    bids = normalize_levels(payload.get("bids"), descending=True)
    asks = normalize_levels(payload.get("asks"), descending=False)

    spread = None
    if bids and asks:
        spread = str(
            Decimal(asks[0]["price"]) - Decimal(bids[0]["price"])
        )

    return {
        "bids": bids,
        "asks": asks,
        "spread": spread,
        "last_trade_price": payload.get("last_trade_price"),
        "timestamp": payload.get("timestamp"),
    }


@router.get("/{token_id}/history")
async def token_history(
    request: Request,
    token_id: str = Path(pattern=r"^[0-9]+$", max_length=100),
    interval: HistoryInterval = Query(default="max"),
):
    points: dict[int, float] = {}
    cursor: str | None = None
    seen_cursors: set[str] = set()

    while True:
        params = {
            "token_id": token_id,
            "interval": interval,
        }

        if cursor:
            params["cursor"] = cursor

        payload = await upstream_json(
            request,
            f"{DATA_URL}/v2/prices-history",
            params,
        )

        if (
            not isinstance(payload, dict)
            or not isinstance(payload.get("data"), list)
        ):
            raise HTTPException(502, "Unexpected price-history response.")

        for item in payload["data"]:
            if not isinstance(item, dict):
                continue

            try:
                timestamp = int(item["timestamp"])
                price = float(item["price"])
            except (KeyError, TypeError, ValueError, OverflowError):
                continue

            if timestamp >= 0 and math.isfinite(price) and 0 <= price <= 1:
                points[timestamp] = price

        pagination = payload.get("pagination") or {}
        if not isinstance(pagination, dict):
            raise HTTPException(502, "Unexpected history pagination.")

        next_cursor = pagination.get("next_cursor")

        if not next_cursor:
            break

        if not isinstance(next_cursor, str) or next_cursor in seen_cursors:
            raise HTTPException(502, "Invalid history pagination cursor.")

        seen_cursors.add(next_cursor)
        cursor = next_cursor

    return {
        "interval": interval,
        "points": [
            {"timestamp": timestamp, "price": points[timestamp]}
            for timestamp in sorted(points)
        ],
    }