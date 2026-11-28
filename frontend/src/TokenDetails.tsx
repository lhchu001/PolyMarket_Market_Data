import { useEffect, useState } from "react";

import "./token-details.css";

const API = "http://localhost:8000";

type Level = {
  price: string;
  size: string;
};

type Book = {
  bids: Level[];
  asks: Level[];
  spread: string | null;
  last_trade_price: string | null;
  timestamp: string | number | null;
};

type HistoryPoint = {
  timestamp: number;
  price: number;
};

type History = {
  interval: string;
  points: HistoryPoint[];
};

type Panel = "book" | "graph" | null;
type Interval = "1h" | "6h" | "1d" | "1w" | "1m" | "max";

function usePolling<T>(url: string, delay: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updated, setUpdated] = useState<Date | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    setData(null);
    setError(null);
    setUpdated(null);

    async function load() {
      try {
        const response = await fetch(url, {
          signal: controller.signal,
        });

        if (!response.ok) {
          let message = `HTTP ${response.status}`;

          try {
            const body = await response.json() as {
              detail?: unknown;
            };
            if (typeof body.detail === "string") {
              message = body.detail;
            }
          } catch {
            // Keep the HTTP status if the response is not JSON.
          }

          throw new Error(message);
        }

        const result = await response.json() as T;

        if (active) {
          setData(result);
          setError(null);
          setUpdated(new Date());
        }
      } catch (failure) {
        if (active && !controller.signal.aborted) {
          setError(
            failure instanceof Error
              ? failure.message
              : "Request failed",
          );
        }
      } finally {
        if (active) {
          timer = setTimeout(() => void load(), delay);
        }
      }
    }

    void load();

    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [url, delay]);

  return { data, error, updated };
}

function cents(value: string | number | null): string {
  if (value === null || value === "") return "—";

  const number = Number(value);
  if (!Number.isFinite(number)) return "—";

  return `${(number * 100).toLocaleString(undefined, {
    maximumFractionDigits: 3,
  })}¢`;
}

function shares(value: number): string {
  return value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function dollars(value: number): string {
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function DepthRows({
  levels,
  side,
}: {
  levels: Level[];
  side: "asks" | "bids";
}) {
  let runningTotal = 0;

  // API levels are already sorted from the best price outward.
  const rows = levels.map((level) => {
    const price = Number(level.price);
    const size = Number(level.size);
    runningTotal += price * size;

    return {
      price,
      size,
      total: runningTotal,
    };
  });

  // Show only the nearest 12 levels per side.
  const visible = rows.slice(0, 12);
  const maxTotal = visible.at(-1)?.total || 1;

  // Like the official layout: the best ask is nearest the spread.
  const displayed = side === "asks"
    ? [...visible].reverse()
    : visible;

  if (displayed.length === 0) {
    return (
      <tbody>
        <tr>
          <td colSpan={4} className="td-empty">
            No {side} available.
          </td>
        </tr>
      </tbody>
    );
  }

  return (
    <tbody className={side}>
      {displayed.map((row) => (
        <tr key={row.price}>
          <td>{side === "asks" ? "Ask" : "Bid"}</td>
          <td>{cents(row.price)}</td>
          <td>{shares(row.size)}</td>
          <td
            style={{
              backgroundImage: `linear-gradient(
                to right,
                ${side === "asks" ? "#fee2e2" : "#dcfce7"} 0%,
                ${side === "asks" ? "#fee2e2" : "#dcfce7"}
                  ${(row.total / maxTotal) * 100}%,
                transparent ${(row.total / maxTotal) * 100}%,
                transparent 100%
              )`,
            }}
          >
            {dollars(row.total)}
          </td>
        </tr>
      ))}
    </tbody>
  );
}

function OrderBook({ assetId }: { assetId: string }) {
  const { data, error, updated } = usePolling<Book>(
    `${API}/api/tokens/${encodeURIComponent(assetId)}/book`,
    2000,
  );

  return (
    <div>
      <p className="td-caption">
        Order-book snapshot · refreshes every 2 seconds
        {updated && ` · fetched ${updated.toLocaleTimeString()}`}
      </p>

      {error && (
        <p className="td-error" role="alert">
          {error}
          {data && " Previously fetched snapshot remains visible."}
        </p>
      )}

      {!data && !error && <p>Loading order book…</p>}

      {data && (
        <>
          <div className="td-table-wrap">
            <table className="td-book">
              <thead>
                <tr>
                  <th>Side</th>
                  <th>Price</th>
                  <th>Shares</th>
                  <th>Cumulative total</th>
                </tr>
              </thead>

              <DepthRows levels={data.asks} side="asks" />

              <tbody>
                <tr className="td-spread">
                  <td colSpan={2}>
                    Last: {cents(data.last_trade_price)}
                  </td>
                  <td colSpan={2}>
                    Spread: {cents(data.spread)}
                  </td>
                </tr>
              </tbody>

              <DepthRows levels={data.bids} side="bids" />
            </table>
          </div>

          <p className="td-caption">
            Up to 12 nearest levels per side. Total is cumulative
            price × shares from the best price outward, calculated
            separately for asks and bids.
          </p>
        </>
      )}
    </div>
  );
}

function HistoryChart({ points }: { points: HistoryPoint[] }) {
  const [hovered, setHovered] = useState<number | null>(null);

  if (points.length === 0) {
    return <p>No historical prices are available for this range.</p>;
  }

  const width = 900;
  const height = 300;
  const left = 25;
  const right = 65;
  const top = 18;
  const bottom = 40;

  const first = points[0].timestamp;
  const last = points[points.length - 1].timestamp;
  const span = Math.max(1, last - first);

  const x = (timestamp: number) =>
    left + ((timestamp - first) / span) * (width - left - right);

  const y = (price: number) =>
    top + (1 - price) * (height - top - bottom);

  const path = points.map((point, index) =>
    `${index === 0 ? "M" : "L"} ${x(point.timestamp)} ${y(point.price)}`,
  ).join(" ");

  const selected = hovered === null ? null : points[hovered];

  return (
    <div>
      <div className="td-chart-readout" aria-live="polite">
        {selected
          ? `${(selected.price * 100).toFixed(2)}% · ${
              new Date(selected.timestamp * 1000).toLocaleString()
            }`
          : "Move the pointer over the chart to inspect a price."}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="td-chart"
        role="img"
        aria-label="Historical outcome price, displayed as a percentage"
        onMouseLeave={() => setHovered(null)}
        onMouseMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const pointerX =
            ((event.clientX - rect.left) / rect.width) * width;

          const ratio = Math.max(
            0,
            Math.min(1, (pointerX - left) / (width - left - right)),
          );
          const target = first + ratio * span;

          // History timestamps need not be evenly spaced.
          let low = 0;
          let high = points.length - 1;

          while (low < high) {
            const middle = Math.floor((low + high) / 2);
            if (points[middle].timestamp < target) low = middle + 1;
            else high = middle;
          }

          const previous = Math.max(0, low - 1);
          setHovered(
            Math.abs(points[previous].timestamp - target) <
            Math.abs(points[low].timestamp - target)
              ? previous
              : low,
          );
        }}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((price) => (
          <g key={price}>
            <line
              x1={left}
              x2={width - right}
              y1={y(price)}
              y2={y(price)}
              stroke="#e2e8f0"
              strokeDasharray="3 4"
            />
            <text
              x={width - right + 10}
              y={y(price) + 4}
              fontSize="12"
              fill="#64748b"
            >
              {price * 100}%
            </text>
          </g>
        ))}

        <path
          d={path}
          fill="none"
          stroke="#2563eb"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />

        {points.length === 1 && (
          <circle
            cx={x(first)}
            cy={y(points[0].price)}
            r="4"
            fill="#2563eb"
          />
        )}

        {selected && (
          <g>
            <line
              x1={x(selected.timestamp)}
              x2={x(selected.timestamp)}
              y1={top}
              y2={height - bottom}
              stroke="#94a3b8"
            />
            <circle
              cx={x(selected.timestamp)}
              cy={y(selected.price)}
              r="4"
              fill="#2563eb"
            />
          </g>
        )}

        <text x={left} y={height - 10} fontSize="12" fill="#64748b">
          {new Date(first * 1000).toLocaleString()}
        </text>

        <text
          x={width - right}
          y={height - 10}
          textAnchor="end"
          fontSize="12"
          fill="#64748b"
        >
          {new Date(last * 1000).toLocaleString()}
        </text>
      </svg>
    </div>
  );
}

function Graph({ assetId }: { assetId: string }) {
  const [interval, setInterval] = useState<Interval>("max");

  const { data, error, updated } = usePolling<History>(
    `${API}/api/tokens/${encodeURIComponent(assetId)}/history?interval=${interval}`,
    60000,
  );

  const ranges: [Interval, string][] = [
    ["1h", "1H"],
    ["6h", "6H"],
    ["1d", "1D"],
    ["1w", "1W"],
    ["1m", "1M"],
    ["max", "ALL"],
  ];

  return (
    <div>
      <div className="td-ranges">
        {ranges.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={value === interval}
            className={value === interval ? "active" : ""}
            onClick={() => setInterval(value)}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <p className="td-error" role="alert">
          {error}
          {data && " Previously fetched history remains visible."}
        </p>
      )}

      {!data && !error && <p>Loading historical prices…</p>}

      {data && <HistoryChart key={interval} points={data.points} />}

      <p className="td-caption">
        Polymarket historical outcome price · 1M means one month
        {updated && ` · fetched ${updated.toLocaleTimeString()}`}
        . Refreshes every 60 seconds while open.
      </p>
    </div>
  );
}

export function TokenDetails({
  assetId,
  outcome,
}: {
  assetId: string;
  outcome: string;
}) {
  const [panel, setPanel] = useState<Panel>(null);

  function toggle(next: Exclude<Panel, null>) {
    setPanel((current) => current === next ? null : next);
  }

  return (
    <div className="td-root">
      <div className="td-controls">
        <button
          type="button"
          aria-label={`Toggle ${outcome} order book`}
          aria-expanded={panel === "book"}
          className={panel === "book" ? "active" : ""}
          onClick={() => toggle("book")}
        >
          Order Book
        </button>

        <button
          type="button"
          aria-label={`Toggle ${outcome} historical graph`}
          aria-expanded={panel === "graph"}
          className={panel === "graph" ? "active" : ""}
          onClick={() => toggle("graph")}
        >
          Graph
        </button>
      </div>

      {panel && (
        <section
          className="td-panel"
          aria-label={`${outcome} ${
            panel === "book" ? "order book" : "historical graph"
          }`}
        >
          <h4>
            {outcome} · {panel === "book" ? "Order Book" : "Graph"}
          </h4>

          {panel === "book"
            ? <OrderBook assetId={assetId} />
            : <Graph assetId={assetId} />}
        </section>
      )}
    </div>
  );
}