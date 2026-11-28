from decimal import Decimal

from pydantic import BaseModel, Field


class EventMarket(BaseModel):
    id: str
    question: str
    label: str
    outcomes: list[str] = Field(default_factory=list)
    asset_ids: list[str] = Field(default_factory=list)
    outcome_prices: list[Decimal | None] = Field(default_factory=list)
    volume: Decimal | None = None
    volume_24hr: Decimal | None = None


class PolymarketEvent(BaseModel):
    id: str
    title: str
    slug: str
    volume: Decimal | None = None
    volume_24hr: Decimal | None = None
    markets: list[EventMarket] = Field(default_factory=list)

    @property
    def asset_ids(self) -> list[str]:
        return list(
            dict.fromkeys(
                asset_id
                for market in self.markets
                for asset_id in market.asset_ids
            )
        )


class MarketQuote(BaseModel):
    asset_id: str
    best_bid: Decimal | None = None
    best_ask: Decimal | None = None
    last_price: Decimal | None = None
    updated_at: int | None = None