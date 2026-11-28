import asyncio
import json
import logging
from decimal import Decimal

from websockets.asyncio.client import connect

from .config import get_settings
from .gamma import decimal_value
from .models import MarketQuote

logger = logging.getLogger(__name__)


class PolymarketStream:
    def __init__(self, asset_ids: list[str]) -> None:
        self.quotes = {
            asset_id: MarketQuote(asset_id=asset_id)
            for asset_id in asset_ids
        }

    def reset(self) -> None:
        self.quotes = {
            asset_id: MarketQuote(asset_id=asset_id)
            for asset_id in self.quotes
        }

    def handle(self, parsed: object) -> None:
        events = parsed if isinstance(parsed, list) else [parsed]

        for event in events:
            if not isinstance(event, dict):
                continue

            event_type = event.get("event_type")

            if event_type == "price_change":
                for change in event.get("price_changes", []):
                    quote = self.quotes.get(change.get("asset_id"))

                    if quote is None:
                        continue

                    if "best_bid" in change:
                        quote.best_bid = decimal_value(change["best_bid"])
                    if "best_ask" in change:
                        quote.best_ask = decimal_value(change["best_ask"])

                    quote.updated_at = self.timestamp(event)
                continue

            quote = self.quotes.get(event.get("asset_id"))

            if quote is None:
                continue

            if event_type == "book":
                quote.best_bid = self.best_price(event.get("bids"), True)
                quote.best_ask = self.best_price(event.get("asks"), False)
                quote.updated_at = self.timestamp(event)

            elif event_type == "last_trade_price":
                quote.last_price = decimal_value(event.get("price"))
                quote.updated_at = self.timestamp(event)

    @staticmethod
    def timestamp(event: dict) -> int | None:
        try:
            return int(event["timestamp"])
        except (KeyError, TypeError, ValueError):
            return None

    @staticmethod
    def best_price(levels: object, bid: bool) -> Decimal | None:
        prices: list[Decimal] = []

        if not isinstance(levels, list):
            return None

        for level in levels:
            if not isinstance(level, dict):
                continue

            price = decimal_value(level.get("price"))
            size = decimal_value(level.get("size"))

            if price is not None and size is not None and size > 0:
                prices.append(price)

        if not prices:
            return None

        return max(prices) if bid else min(prices)

    async def receive(self, ws) -> None:
        async for raw in ws:
            if raw in ("PONG", b"PONG"):
                continue

            try:
                self.handle(json.loads(raw))
            except (json.JSONDecodeError, UnicodeDecodeError):
                logger.warning("Ignoring non-JSON market frame")

    async def heartbeat(self, ws) -> None:
        while True:
            await asyncio.sleep(10)
            await ws.send("PING")

    async def run(self) -> None:
        if not self.quotes:
            return

        while True:
            tasks: list[asyncio.Task] = []

            try:
                self.reset()

                async with connect(
                    get_settings()["market_ws"],
                    ping_interval=None,
                    open_timeout=15,
                    close_timeout=5,
                ) as ws:
                    await ws.send(
                        json.dumps({
                            "type": "market",
                            "assets_ids": list(self.quotes),
                        })
                    )

                    tasks = [
                        asyncio.create_task(self.receive(ws)),
                        asyncio.create_task(self.heartbeat(ws)),
                    ]

                    try:
                        done, _ = await asyncio.wait(
                            tasks,
                            return_when=asyncio.FIRST_COMPLETED,
                        )

                        for task in done:
                            task.result()
                    finally:
                        for task in tasks:
                            task.cancel()
                        await asyncio.gather(
                            *tasks, return_exceptions=True
                        )

            except asyncio.CancelledError:
                raise
            except Exception:
                logger.exception("Market stream interrupted")

            await asyncio.sleep(2)