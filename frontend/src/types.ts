export type EventMarket = {
  id: string;
  question: string;
  label: string;
  outcomes: string[];
  asset_ids: string[];
  outcome_prices: (string | null)[];
  volume: string | null;
  volume_24hr: string | null;
};

export type PolymarketEventSummary = {
  id: string;
  title: string;
  slug: string;
  market_count: number;
  asset_count: number;
  volume: string | null;
  volume_24hr: string | null;
};

export type PolymarketEventDetail = {
  id: string;
  title: string;
  slug: string;
  volume: string | null;
  volume_24hr: string | null;
  markets: EventMarket[];
};

export type MarketQuote = {
  asset_id: string;
  best_bid: string | null;
  best_ask: string | null;
  last_price: string | null;
  updated_at: number | null;
};

export type QuoteMap = Record<string, MarketQuote>;

export type ServerMessage =
  | {
      type: "selected";
      event_id: string;
      title: string;
      asset_ids: string[];
    }
  | {
      type: "quotes";
      event_id: string | null;
      quotes: QuoteMap;
    }
  | {
      type: "selection_error";
      event_id: string;
      message: string;
    };