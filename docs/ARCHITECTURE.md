# Architecture

## Overview

```text
                      Gamma HTTP API
                            |
                   Startup catalog load
                            |
                            v
Browser <---------- FastAPI backend ----------> CLOB WebSocket
   |                   |      |
   |                   |      +-- Live selected-event quotes
   |                   |
   |                   +-------- CLOB order-book HTTP snapshots
   |                   |
   |                   +-------- Data API historical prices
   |
   +-- React event list
   +-- Outcome quotes and probabilities
   +-- Expandable order-book panel
   +-- Expandable historical graph
```

## Backend startup

The application entry point is:

```text
app.dashboard:app
```

dashboard.py imports the FastAPI application from main.py and registers
the additional token market-data router.

The FastAPI lifespan handler:

1. Creates an asynchronous HTTP client.
2. Retrieves the event catalog through Gamma's /events/keyset endpoint.
3. Follows next_cursor until pagination completes.
4. Retains active, non-closed, non-archived events.
5. Stores normalized events in memory.
6. Allows request handling to begin.

A catalog failure causes startup to fail visibly.

## Event selection

1. The frontend requests GET /api/events.
2. The user selects an event.
3. The frontend clears the previous event's quote display.
4. It requests GET /api/events/{event_id}.
5. It sends a select message through /ws/quotes.
6. The backend cancels the previous selected-event stream.
7. It creates a stream for the new event's asset IDs.
8. Live messages update the session's quote objects.
9. The browser receives quote snapshots at the configured cadence.

Quote example:

```json
{
  "type": "select",
  "event_id": "example-event-id"
}
```

Each browser quote connection has its own selected-event stream.

## Live market messages

The ingestion code handles both:

- A single JSON event object.
- An array of JSON event objects.

Supported message types include:

- book
- price_change
- last_trade_price

The quote cache is not a full incremental depth cache. It retains
the values needed for the quote interface.

## Outcome names

Gamma provides aligned arrays:

```text
outcomes[index] <-> clobTokenIds[index]
```

The backend normalizes clobTokenIds into asset_ids.

The UI uses asset IDs internally and displays outcome names.

A market's short label comes from groupItemTitle when available;
otherwise it uses the market question.

## Probability calculation

1. Read best bid and best ask.
2. If both exist, are ordered correctly, and their spread is at most
   0.10, use the midpoint.
3. If the spread is wider and a last trade is available, use that trade.
4. Otherwise use Gamma's outcome reference price.
5. Multiply by 100 and round for display.

The displayed source distinguishes live midpoint, last trade, and
Gamma fallback.

No probability is invented for an event as a whole when its markets
represent different questions.

## Volumes

Event and market total/24-hour volume metadata comes from Gamma.

Selected-event metadata refreshes approximately every 30 seconds.

Volumes are not reconstructed by summing messages observed during
the local application's lifetime.

## Expanded order books

Opening Order Book mounts a polling component:

1. Browser requests /api/tokens/{token_id}/book.
2. Backend requests the CLOB /book endpoint.
3. Backend validates and aggregates price levels.
4. Bids are sorted descending; asks ascending.
5. Browser displays up to 12 nearest levels per side.

The best ask is nearest the spread line. Cumulative dollar depth is
calculated from the best price outward, independently per side.

Snapshots refresh approximately every 2 seconds while open.

## Historical graphs

Opening Graph requests /api/tokens/{token_id}/history.

The backend requests Data API v2 historical prices and follows
returned pagination cursors.

The browser plots timestamps on the horizontal axis and prices,
formatted as percentages, on the vertical axis.

No interpolation is used to fabricate missing observations.

The SVG line connects returned observations visually. The chart is
not a guarantee of continuous data coverage between them.

## Cleanup

- Changing events removes the previous event's panels.
- Closing a panel aborts its browser request and stops polling.
- Closing a browser socket cancels its backend session tasks.
- Upstream quote streams reconnect after interruptions.

## Current limitations

- Catalog discovery is a startup operation.
- There is no persistent database or historical archive.
- Large catalogs are not virtualized.
- History responses are accumulated in memory.
- Polling can increase upstream traffic with many open panels.
- API schemas and availability can change.
- Backend-connected status does not certify upstream freshness.
- REST snapshot timestamps and WebSocket quote times can differ.