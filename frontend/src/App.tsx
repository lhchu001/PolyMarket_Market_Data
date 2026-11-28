import { Fragment, useState } from "react";

import { TokenDetails } from "./TokenDetails";
import { useLiveMarkets } from "./useLiveMarkets";

import type {
  EventMarket,
  MarketQuote,
  QuoteMap,
} from "./types";

import "./dashboard.css";

function numeric(value: string | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;

  const result = Number(value);
  return Number.isFinite(result) ? result : null;
}

function money(value: string | null | undefined): string {
  const number = numeric(value);

  return number === null
    ? "—"
    : number.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
      });
}

function cents(value: string | null | undefined): string {
  const number = numeric(value);

  return number === null
    ? "—"
    : `${(number * 100).toLocaleString(undefined, {
        maximumFractionDigits: 3,
      })}¢`;
}

function probability(
  quote: MarketQuote | undefined,
  fallback: string | null | undefined,
): { value: number | null; source: string } {
  const bid = numeric(quote?.best_bid);
  const ask = numeric(quote?.best_ask);
  const last = numeric(quote?.last_price);

  if (bid !== null && ask !== null && ask >= bid) {
    if (ask - bid <= 0.10 + 1e-10) {
      return {
        value: (bid + ask) / 2,
        source: "Live midpoint",
      };
    }

    if (last !== null) {
      return {
        value: last,
        source: "Last trade: spread exceeds 10¢",
      };
    }
  }

  return {
    value: numeric(fallback),
    source: "Gamma reference price; live inputs incomplete",
  };
}

function percentage(value: number | null): string {
  return value === null ? "—" : `${Math.round(value * 100)}%`;
}

function MarketCard({
  market,
  quotes,
}: {
  market: EventMarket;
  quotes: QuoteMap;
}) {
  const yesIndex = market.outcomes.findIndex(
    (outcome) => outcome.toLowerCase() === "yes",
  );

  const headline = yesIndex >= 0
    ? probability(
        quotes[market.asset_ids[yesIndex]],
        market.outcome_prices[yesIndex],
      )
    : null;

  return (
    <article className="market-card">
      <div className="market-heading">
        <div>
          <h3>{market.label}</h3>

          {market.label !== market.question && (
            <p className="muted">{market.question}</p>
          )}

          <p className="muted">
            {money(market.volume)} total volume
            {" · "}
            {money(market.volume_24hr)} past 24h
          </p>
        </div>

        {headline && (
          <div className="headline" title={headline.source}>
            {percentage(headline.value)}
            <small>Yes chance</small>
          </div>
        )}
      </div>

      {market.asset_ids.length === 0 ? (
        <p className="muted">No subscribable outcome tokens.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Outcome</th>
                <th>Chance</th>
                <th>Buy</th>
                <th>Sell</th>
                <th>Last trade</th>
                <th>Price source</th>
              </tr>
            </thead>

            <tbody>
              {market.asset_ids.map((assetId, index) => {
                const quote = quotes[assetId];

                const outcome =
                  market.outcomes[index] || `Outcome ${index + 1}`;

                const chance = probability(
                  quote,
                  market.outcome_prices[index],
                );

                return (
                  <Fragment key={assetId}>
                    <tr>
                      <td>{outcome}</td>
                      <td className="chance">
                        {percentage(chance.value)}
                      </td>

                      <td>
                        <span className="buy">
                          Buy {cents(quote?.best_ask)}
                        </span>
                      </td>

                      <td>
                        <span className="sell">
                          Sell {cents(quote?.best_bid)}
                        </span>
                      </td>

                      <td>{cents(quote?.last_price)}</td>

                      <td className="muted">{chance.source}</td>
                    </tr>

                    <tr className="token-detail-row">
                      <td colSpan={6}>
                        <TokenDetails
                          key={assetId}
                          assetId={assetId}
                          outcome={outcome}
                        />
                      </td>
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </article>
  );
}

export default function App() {
  const data = useLiveMarkets();
  const [search, setSearch] = useState("");

  const filtered = data.events.filter((event) =>
    event.title.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <div className="dashboard">
      <aside>
        <header>
          <h1>Polymarket Live</h1>

          <p className="muted">
            {data.eventsLoading
              ? "Loading catalog…"
              : `${data.events.length} active events`}
          </p>

          <input
            type="search"
            aria-label="Search events"
            placeholder="Search all loaded events…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </header>

        <nav className="event-list" aria-label="Active events">
          {filtered.map((event) => (
            <button
              key={event.id}
              type="button"
              className={
                data.selectedEventId === event.id ? "selected" : ""
              }
              onClick={() => data.selectEvent(event)}
            >
              <strong>{event.title}</strong>
              <small>
                {event.market_count} markets
                {" · "}
                {money(event.volume)} Vol.
              </small>
            </button>
          ))}

          {!data.eventsLoading && filtered.length === 0 && (
            <p className="muted">No matching events.</p>
          )}
        </nav>
      </aside>

      <main>
        <div className="page-heading">
          <h2>{data.selectedEventTitle || "Select an event"}</h2>

          <span className={data.connected ? "online" : "offline"}>
            Backend {data.connected ? "connected" : "disconnected"}
          </span>
        </div>

        {data.error && (
          <div className="error" role="alert">
            {data.error}
          </div>
        )}

        {!data.selectedEventId && (
          <p className="muted">
            Select an event to view its outcomes, probabilities,
            quotes, order books, and historical graphs.
          </p>
        )}

        {data.selectedEventId &&
          !data.selectedEvent &&
          !data.error && (
            <p className="muted">Loading event details…</p>
          )}

        {data.selectedEvent && (
          <>
            <div className="event-volume">
              <div>
                <small>Event total volume</small>
                <strong>{money(data.selectedEvent.volume)}</strong>
              </div>

              <div>
                <small>Event past 24 hours</small>
                <strong>
                  {money(data.selectedEvent.volume_24hr)}
                </strong>
              </div>
            </div>

            {data.selectedEvent.markets.map((market) => (
              <MarketCard
                key={`${data.selectedEvent!.id}:${market.id}`}
                market={market}
                quotes={data.quotes}
              />
            ))}

            {data.selectedEvent.markets.length === 0 && (
              <p className="muted">
                No active markets in this event.
              </p>
            )}

            <p className="muted footnote">
              Quotes update through the existing WebSocket.
              Expanded order books refresh every 2 seconds;
              historical graphs refresh every 60 seconds.
              Volume is reported per event and market, not separately
              per Yes/No token. All controls are read-only.
            </p>
          </>
        )}
      </main>
    </div>
  );
}