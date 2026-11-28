# PolyMarket Market Data

A read-only Polymarket market-data dashboard built with Python,
FastAPI, React, TypeScript, and Vite.

Browse active events, inspect named outcomes, monitor live quotes
and implied probabilities, and expand individual outcomes to view
order-book depth and historical prices.

This is an independent project. It is not affiliated with or endorsed
by Polymarket.

## Features

- Load active, non-closed events during backend startup.
- Follow Gamma cursor pagination instead of limiting discovery to
  the first page.
- Search the loaded event catalog.
- Select an event and automatically switch its live subscription.
- Display market questions and outcome names instead of visible
  token IDs.
- Display Buy and Sell quotes in cents per share.
- Display market-implied probabilities.
- Display total and 24-hour event and market volumes.
- Expand an outcome's order book.
- Expand an outcome's historical price graph.
- Switch historical graph ranges.
- Reconnect browser quote connections.
- Maintain separate selected-event subscriptions for browser sessions.

## Read-only scope

The application does not:

- Connect a wallet.
- Request private keys.
- Sign transactions.
- Place, cancel, or manage orders.

Buy and Sell labels describe available quotes. They are not trading
buttons and do not guarantee execution at the displayed price.

## Technology stack

| Layer | Technology |
| --- | --- |
| Backend | Python, FastAPI, Uvicorn |
| HTTP client | HTTPX |
| Upstream streaming | websockets |
| Models | Pydantic |
| Frontend | React, TypeScript |
| Development/build tooling | Vite, npm |
| Graph | SVG, without an additional charting dependency |
| Unit tests | Python unittest |
| CI | GitHub Actions |

## Project structure

```text
backend/app/
  config.py         Environment configuration
  models.py         Event, market, and quote schemas
  gamma.py          Event discovery and metadata retrieval
  polymarket.py     Selected-event live quote ingestion
  main.py           FastAPI lifecycle and existing application routes
  market_data.py    Token order-book and historical-price routes
  dashboard.py      Complete backend application entry point

frontend/src/
  App.tsx             Event list and quote interface
  types.ts            Frontend data contracts
  useLiveMarkets.ts   Catalog, metadata, and WebSocket management
  TokenDetails.tsx    Expandable order books and historical graphs
  dashboard.css       Dashboard layout
  token-details.css   Detail-panel styling

docs/
  ARCHITECTURE.md    Workflow, data sources, and limitations
  TESTING.md        Automated and manual verification
  DEPLOYMENT.md     GitHub publication and hosting notes
```

## Application workflow

1. FastAPI retrieves the active event catalog from Gamma during startup.
2. The browser loads the catalog from the backend.
3. The user selects an event.
4. The browser sends its event ID over the quote WebSocket.
5. The backend subscribes to the selected event's outcome token IDs.
6. Live book and trade messages update in-memory quotes.
7. The browser renders named outcomes, probabilities, Buy/Sell prices,
   and volumes.
8. Opening Order Book starts snapshot polling for that outcome.
9. Opening Graph requests that outcome's historical prices.
10. Closing a detail panel stops its polling.

See [Architecture](docs/ARCHITECTURE.md) for the detailed data flow.

## Prerequisites

- Git
- Python 3.13 recommended
- Node.js 24 LTS recommended
- npm supplied with Node.js
- Internet access to Polymarket's public APIs
- A browser with WebSocket and SVG support

Python 3.13 and Node.js 24 are the initial CI targets, not a claim that
all other versions are unsupported. Check the installed Vite package's
Node.js engine requirements before choosing another Node.js version.

The commands below use Windows Command Prompt unless stated otherwise.

## Installation

### 1. Obtain the source

Clone your GitHub repository and enter its directory.

If working in a local directory with spaces:

```bat
cd /d ".\PolyMarket Market Data"
```

### 2. Create the backend environment

```bat
cd backend
py -3.13 -m venv .venv
.venv\Scripts\activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

If the Python launcher is unavailable, use the appropriate Python
executable:

```bat
python -m venv .venv
```

On macOS/Linux:

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
```

### 3. Configure the backend

Windows:

```bat
copy .env.example .env
```

macOS/Linux:

```bash
cp .env.example .env
```

Default configuration:

| Variable | Default | Purpose |
| --- | --- | --- |
| POLYMARKET_GAMMA_URL | https://gamma-api.polymarket.com | Catalog and metadata |
| POLYMARKET_MARKET_WS | wss://ws-subscriptions-clob.polymarket.com/ws/market | Live quotes |
| EVENTS_PAGE_SIZE | 100 | Catalog page size |
| UI_UPDATE_INTERVAL_MS | 100 | Browser quote update cadence |
| FRONTEND_ORIGINS | localhost/127.0.0.1 on port 5173 | Allowed frontend origins |

No wallet credentials or API keys are required by the current
read-only implementation.

The order-book and history hosts are currently defined in
`backend/app/market_data.py`.

### 4. Install frontend dependencies

Open a second terminal:

```bat
cd /d ".\PolyMarket Market Data\frontend"
npm ci
```

Use `npm ci` when the committed package-lock.json is present.

If creating the lockfile for the first time:

```bat
npm install
```

Commit the resulting package-lock.json. Do not recreate the Vite
scaffold inside an existing project.

## Run in development

### Terminal 1: backend

From backend/, with the virtual environment activated:

```bat
python -m uvicorn app.dashboard:app --reload --port 8000
```

Use `app.dashboard:app`, not `app.main:app`; dashboard.py registers
the order-book and history routes.

Catalog loading can take time. Wait for:

```text
Application startup complete.
```

### Terminal 2: frontend

From frontend/:

```bat
npm run dev -- --port 5173 --strictPort
```

Open:

```text
http://localhost:5173
```

Keep both terminals running.

## Build

From frontend/:

```bat
npm run build
```

The expected build script is:

```text
tsc -b && vite build
```

This checks TypeScript and creates frontend/dist/.

For a local build preview on the already-allowed development origin:

```bat
npm run preview -- --port 5173 --strictPort
```

Stop the development server first so port 5173 is available.

Preview is for local verification, not a production hosting strategy.

## API overview

| Route | Purpose |
| --- | --- |
| GET /health | Catalog readiness information |
| GET /api/events | Loaded event summaries |
| GET /api/events/{event_id} | Refreshed event/market metadata |
| WS /ws/quotes | Event selection and live quotes |
| GET /api/tokens/{token_id}/book | Order-book snapshot |
| GET /api/tokens/{token_id}/history | Historical outcome prices |
| GET /docs | Interactive FastAPI API documentation |

## Data interpretation

### Buy and Sell

- Buy uses the lowest available ask.
- Sell uses the highest available bid.
- Prices are displayed in cents per share.

### Probability

The interface uses:

- The live bid/ask midpoint when the spread is at most 10 cents.
- The last traded price when the spread exceeds 10 cents and that
  trade price is available.
- Gamma's outcome reference price when live inputs are incomplete.

Percentages are rounded for display. They are market-implied
probabilities, not guarantees or objective forecasts.

### Volume

Volume is displayed at event and market levels.

The dashboard does not claim a separate cumulative volume for each
Yes/No outcome token. Event volume can include markets not currently
visible in the active-market list.

### Refresh behavior

| Data | Behavior |
| --- | --- |
| Event catalog | Loaded at backend startup |
| Selected-event metadata and volumes | Refreshed approximately every 30 seconds |
| Live quotes | WebSocket |
| Expanded order book | Snapshot refreshed approximately every 2 seconds |
| Expanded graph | History refreshed approximately every 60 seconds |

Closing a detail panel stops its polling.

## Testing

Backend unit tests:

```bat
cd backend
python -m unittest discover -s tests -v
```

Frontend checks:

```bat
cd frontend
npm run build
npm run lint
```

See [Testing](docs/TESTING.md) for manual, integration, and release checks.

The initial unit tests cover parsing and quote/book handling. They do
not establish complete API, browser, or deployment coverage.

## Screenshots

images/polymarket_market_data_p1.jpg

images/polymarket_market_data_p2.jpg

images/polymarket_market_data_p3.jpg

images/polymarket_market_data_p4.jpg

images/polymarket_market_data_p5.jpg

## Known limitations

- The entire catalog is loaded before startup completes.
- Catalog membership is refreshed by restarting the backend.
- Large catalogs are rendered without list virtualization.
- Each browser session maintains its own upstream subscription.
- Order-book depth uses periodic snapshots, not incremental live depth.
- Price histories may be sparse or unavailable for some outcomes.
- Historical API prices can differ from locally calculated live
  midpoint values.
- Last trade remains unavailable until the current quote session
  receives a trade message, unless another data source provides it.
- Public API latency, changes, outages, and limits affect the app.
- No persistent database, authentication, or application rate limiting
  is included.
- Frontend API and WebSocket URLs currently target localhost.
- External data is not runtime-validated comprehensively in the frontend.
- Exact agreement with Polymarket's website is not guaranteed.

## GitHub publication and deployment

See [Deployment](docs/DEPLOYMENT.md).

GitHub hosts this source repository and can run its CI workflow.
GitHub Pages cannot run the Python backend.

Do not publish the current localhost-configured frontend as a working
public dashboard without first configuring public API/WebSocket URLs.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Security

See [SECURITY.md](SECURITY.md). Do not publish credentials or private
keys in issues, screenshots, logs, or commits.

## License

MIT. See [LICENSE](LICENSE).

The MIT License covers this project's original source code.
Third-party dependencies, data, names, logos, and screenshots remain
subject to their respective licenses and rights.

## Disclaimer

For informational and research purposes only. This project does not
provide investment, legal, or trading advice.

Use of upstream services is subject to their terms, availability,
and applicable restrictions.