import asyncio
import json
import logging
from contextlib import asynccontextmanager, suppress

import httpx
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .gamma import fetch_event, load_active_events
from .polymarket import PolymarketStream

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with httpx.AsyncClient(
        timeout=30,
        follow_redirects=True,
    ) as client:
        app.state.gamma_client = client

        # Startup fails visibly if catalog loading fails.
        events = await load_active_events(client)
        app.state.events = {event.id: event for event in events}

        logger.info(
            "Catalog complete: %d active events",
            len(app.state.events),
        )

        yield


app = FastAPI(title="Polymarket Dashboard", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings()["origins"],
    allow_methods=["GET"],
    allow_headers=["*"],
)


@app.get("/health")
async def health():
    return {
        "status": "ok",
        "catalog_complete": True,
        "events_loaded": len(app.state.events),
    }


@app.get("/api/events")
async def events():
    return {
        "count": len(app.state.events),
        "events": [
            {
                "id": event.id,
                "title": event.title,
                "slug": event.slug,
                "market_count": len(event.markets),
                "asset_count": len(event.asset_ids),
                "volume": (
                    str(event.volume) if event.volume is not None else None
                ),
                "volume_24hr": (
                    str(event.volume_24hr)
                    if event.volume_24hr is not None
                    else None
                ),
            }
            for event in app.state.events.values()
        ],
    }


@app.get("/api/events/{event_id}")
async def event_detail(event_id: str):
    if event_id not in app.state.events:
        raise HTTPException(404, "Event not found")

    try:
        event = await fetch_event(app.state.gamma_client, event_id)
        app.state.events[event.id] = event
    except (httpx.HTTPError, RuntimeError, ValueError):
        logger.exception("Metadata refresh failed for event %s", event_id)
        raise HTTPException(502, "Could not refresh event metadata")

    return event.model_dump(mode="json")


@app.websocket("/ws/quotes")
async def quote_socket(ws: WebSocket):
    # CORSMiddleware does not validate WebSocket origins.
    origin = ws.headers.get("origin")
    if origin is not None and origin not in get_settings()["origins"]:
        await ws.close(code=1008)
        return

    await ws.accept()

    selected_id: str | None = None
    stream: PolymarketStream | None = None
    stream_task: asyncio.Task | None = None
    send_lock = asyncio.Lock()

    async def send(payload: dict):
        async with send_lock:
            await ws.send_json(payload)

    async def reader():
        nonlocal selected_id, stream, stream_task

        while True:
            try:
                message = await ws.receive_json()
            except json.JSONDecodeError:
                continue

            if not isinstance(message, dict):
                continue
            if message.get("type") != "select":
                continue

            event_id = str(message.get("event_id", ""))
            event = app.state.events.get(event_id)

            if event is None:
                await send({
                    "type": "selection_error",
                    "event_id": event_id,
                    "message": "Event not found",
                })
                continue

            if stream_task is not None:
                stream_task.cancel()
                await asyncio.gather(
                    stream_task, return_exceptions=True
                )

            selected_id = event_id
            stream = PolymarketStream(event.asset_ids)
            stream_task = asyncio.create_task(stream.run())

            await send({
                "type": "selected",
                "event_id": event_id,
                "title": event.title,
                "asset_ids": event.asset_ids,
            })

    async def writer():
        previous = None

        while True:
            payload = {
                "type": "quotes",
                "event_id": selected_id,
                "quotes": {
                    asset_id: quote.model_dump(mode="json")
                    for asset_id, quote in (
                        stream.quotes.items() if stream else []
                    )
                },
            }

            serialized = json.dumps(payload)

            if serialized != previous:
                await send(payload)
                previous = serialized

            await asyncio.sleep(get_settings()["ui_interval"])

    tasks = [
        asyncio.create_task(reader()),
        asyncio.create_task(writer()),
    ]

    try:
        done, _ = await asyncio.wait(
            tasks, return_when=asyncio.FIRST_COMPLETED
        )
        for task in done:
            task.result()
    except WebSocketDisconnect:
        pass
    except Exception:
        logger.exception("Browser quote connection failed")
    finally:
        if stream_task is not None:
            tasks.append(stream_task)

        for task in tasks:
            task.cancel()

        await asyncio.gather(*tasks, return_exceptions=True)

        with suppress(RuntimeError, OSError):
            await ws.close()