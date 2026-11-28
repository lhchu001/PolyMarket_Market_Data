import { useCallback, useEffect, useRef, useState } from "react";

import type {
  PolymarketEventDetail,
  PolymarketEventSummary,
  QuoteMap,
  ServerMessage,
} from "./types";

const API = "http://localhost:8000";
const WS = "ws://localhost:8000/ws/quotes";

export function useLiveMarkets() {
  const [events, setEvents] = useState<PolymarketEventSummary[]>([]);
  const [eventsLoading, setEventsLoading] = useState(true);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [selectedEventTitle, setSelectedEventTitle] = useState("");
  const [selectedEvent, setSelectedEvent] =
    useState<PolymarketEventDetail | null>(null);
  const [quotes, setQuotes] = useState<QuoteMap>({});
  const [connected, setConnected] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [socketError, setSocketError] = useState<string | null>(null);

  const socketRef = useRef<WebSocket | null>(null);
  const selectionRef = useRef<string | null>(null);

  const selectEvent = useCallback((event: PolymarketEventSummary) => {
    if (selectionRef.current === event.id) return;

    selectionRef.current = event.id;
    setSelectedEventId(event.id);
    setSelectedEventTitle(event.title);
    setSelectedEvent(null);
    setQuotes({});
    setDetailError(null);

    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) {
      socket.send(JSON.stringify({
        type: "select",
        event_id: event.id,
      }));
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      try {
        const response = await fetch(`${API}/api/events`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(`Events: HTTP ${response.status}`);

        const data = await response.json() as {
          events: PolymarketEventSummary[];
        };

        if (!Array.isArray(data.events)) {
          throw new Error("Invalid event catalog");
        }

        if (active) {
          setEvents(data.events);
          setCatalogError(null);
        }
      } catch (error) {
        if (active && !controller.signal.aborted) {
          setCatalogError(String(error));
        }
      } finally {
        if (active) setEventsLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (!selectedEventId) return;

    const controller = new AbortController();
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function refresh() {
      try {
        const response = await fetch(
          `${API}/api/events/${encodeURIComponent(selectedEventId!)}`,
          { signal: controller.signal },
        );

        if (!response.ok) {
          throw new Error(`Metadata: HTTP ${response.status}`);
        }

        const detail = await response.json() as PolymarketEventDetail;

        if (active && detail.id === selectionRef.current) {
          setSelectedEvent(detail);
          setDetailError(null);

          setEvents((previous) => previous.map((event) =>
            event.id === detail.id
              ? {
                  ...event,
                  volume: detail.volume,
                  volume_24hr: detail.volume_24hr,
                }
              : event,
          ));
        }
      } catch (error) {
        if (active && !controller.signal.aborted) {
          setDetailError(String(error));
        }
      } finally {
        if (active) timer = setTimeout(() => void refresh(), 30000);
      }
    }

    void refresh();

    return () => {
      active = false;
      controller.abort();
      clearTimeout(timer);
    };
  }, [selectedEventId]);

  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    function connect() {
      if (disposed) return;

      const socket = new WebSocket(WS);
      socketRef.current = socket;

      socket.onopen = () => {
        if (disposed) return;
        setConnected(true);
        setSocketError(null);

        if (selectionRef.current) {
          socket.send(JSON.stringify({
            type: "select",
            event_id: selectionRef.current,
          }));
        }
      };

      socket.onmessage = (message) => {
        if (disposed) return;

        try {
          const data = JSON.parse(String(message.data)) as ServerMessage;
          if (data.event_id !== selectionRef.current) return;

          if (data.type === "quotes") setQuotes(data.quotes);
          if (data.type === "selection_error") setSocketError(data.message);
          if (data.type === "selected") setSocketError(null);
        } catch {
          setSocketError("Invalid quote message");
        }
      };

      socket.onerror = () => {
        if (!disposed) setSocketError("Quote connection error");
      };

      socket.onclose = () => {
        if (disposed) return;
        setConnected(false);
        setQuotes({});
        setSocketError("Backend disconnected; reconnecting…");
        timer = setTimeout(connect, 2000);
      };
    }

    connect();

    return () => {
      disposed = true;
      clearTimeout(timer);
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, []);

  return {
    events,
    eventsLoading,
    selectedEventId,
    selectedEventTitle,
    selectedEvent,
    quotes,
    connected,
    error: catalogError ?? detailError ?? socketError,
    selectEvent,
  };
}