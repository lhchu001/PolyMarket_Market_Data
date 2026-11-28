# Testing

## Test categories

1. Offline unit tests.
2. Frontend type/build and lint checks.
3. Live backend integration checks.
4. Manual browser checks.
5. Release and deployment checks.

The provided unit tests are an initial regression suite, not complete
application coverage.

## 1. Offline backend unit tests

Activate the backend virtual environment.

From backend/:

```bash
python -m unittest discover -s tests -v
```

Tests do not start FastAPI or contact Polymarket.

Covered behavior:

- JSON-list parsing.
- Financial value parsing.
- Order-book level aggregation and sorting.
- Invalid/zero-size level filtering.
- Quote ingestion for arrays of messages.
- Zero-price handling.
- Price-change and trade updates.

## 2. Frontend checks

From frontend/:

```bash
npm ci
npm run build
npm run lint
```

A running Vite development server is not a replacement for these checks.

The build must pass TypeScript checking without duplicate aliases,
missing properties, or suppressed errors.

## 3. Backend integration

Start:

```bash
python -m uvicorn app.dashboard:app --reload --port 8000
```

Wait for startup completion.

### Health

Open:

```text
http://localhost:8000/health
```

Verify:

- status is ok.
- catalog_complete is true.
- events_loaded is nonzero.

Do not assert a fixed number of events.

### API documentation

Open:

```text
http://localhost:8000/docs
```

Verify the catalog, detail, order-book, and history routes are present.

### Catalog and detail

1. Request /api/events.
2. Choose an event ID from that response.
3. Request /api/events/{event_id}.
4. Verify market labels, outcomes, asset_ids, outcome_prices, and
   volume fields.
5. Choose a token ID from that event for the following tests.

### Order book

Request /api/tokens/{token_id}/book.

Verify:

- Bids are descending.
- Asks are ascending.
- Sizes are positive.
- Empty sides are handled.
- Spread is null if either side is empty.
- Token IDs remain internal in the UI.

### History

Request /api/tokens/{token_id}/history?interval=1d.

Verify:

- Timestamps are ascending.
- Prices are within 0 to 1.
- Empty histories produce an empty graph message.
- Returned data is for the selected outcome token.

Use actual catalog IDs, not placeholder IDs.

## 4. Manual browser checklist

Start the frontend:

```bash
npm run dev -- --port 5173 --strictPort
```

Verify:

- [ ] All loaded titles appear without manually entering token IDs.
- [ ] Search filters the catalog.
- [ ] Selecting an event clears the previous event's quotes.
- [ ] Named outcomes are shown.
- [ ] Buy uses ask and Sell uses bid.
- [ ] Probabilities identify their data source.
- [ ] Total and 24-hour volumes are displayed.
- [ ] Missing values are shown as unavailable, not zero.
- [ ] Each outcome has Order Book and Graph controls.
- [ ] Clicking an active control closes it.
- [ ] Switching controls replaces the panel.
- [ ] Closing a panel stops repeated Network requests.
- [ ] Graph range changes load the selected range.
- [ ] Pointer inspection shows a timestamp and price.
- [ ] Changing events closes the old event's panels.
- [ ] Two browser tabs can select different events.
- [ ] Resizing the browser keeps the page usable.

## Failure and recovery checks

- Stop the backend; verify the frontend reports disconnection.
- Restart it; verify the browser quote connection reconnects.
- After a backend restart, reload the page if catalog contents changed.
- Check empty books and unavailable histories where possible.
- Verify errors do not leave fabricated prices on screen.

## Browser diagnostics

In Chrome or Edge:

1. Press F12.
2. Open Console and copy relevant red errors.
3. Open Network, reload, and inspect failed API requests.
4. Select the WS filter and inspect the quotes connection.
5. Open Messages to inspect select and quotes frames.

Capture exact errors rather than only a screenshot where possible.

Do not share secrets or personal information.

## Release checklist

- [ ] Fresh clone installs successfully.
- [ ] package-lock.json is committed and npm ci succeeds.
- [ ] Backend unit tests pass.
- [ ] Frontend build passes.
- [ ] Frontend lint passes.
- [ ] Live catalog and token endpoints work.
- [ ] Manual browser checklist passes.
- [ ] No credentials or local environment files are staged.
- [ ] README and changelog describe the actual release.
- [ ] License holder is correct.
- [ ] GitHub Actions is green.
- [ ] Known limitations are documented.

Record the tested OS, Python version, Node.js version, commit, and date.