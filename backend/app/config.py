import os
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")


@lru_cache
def get_settings() -> dict:
    return {
        "gamma_url": os.getenv(
            "POLYMARKET_GAMMA_URL",
            "https://gamma-api.polymarket.com",
        ).rstrip("/"),
        "market_ws": os.getenv(
            "POLYMARKET_MARKET_WS",
            "wss://ws-subscriptions-clob.polymarket.com/ws/market",
        ),
        "events_page_size": max(
            1, min(int(os.getenv("EVENTS_PAGE_SIZE", "100")), 500)
        ),
        "ui_interval": max(
            0.05, int(os.getenv("UI_UPDATE_INTERVAL_MS", "100")) / 1000
        ),
        "origins": [
            value.strip()
            for value in os.getenv(
                "FRONTEND_ORIGINS",
                "http://localhost:5173,http://127.0.0.1:5173",
            ).split(",")
            if value.strip()
        ],
    }