import "server-only";

export type AlpacaCredentials = {
  apiKeyId: string;
  secretKey: string;
};

export type Account = {
  equity: number;
  lastEquity: number;
  buyingPower: number;
  cash: number;
  portfolioValue: number;
  dayTradeCount: number;
  patternDayTrader: boolean;
};

export type AlpacaAccountResponse = {
  id: string;
  account_number: string;
  status: string;
  crypto_status?: string;
  currency: string;
  cash: string;
  portfolio_value: string;
  equity: string;
  last_equity: string;
  buying_power: string;
  daytrade_count: number;
  pattern_day_trader: boolean;
  trading_blocked: boolean;
  transfers_blocked: boolean;
  account_blocked: boolean;
  created_at: string;
};

export type PortfolioPoint = {
  time: number;
  value: number;
};

export type AlpacaPortfolioHistoryResponse = {
  timestamp?: number[];
  equity?: Array<number | string>;
  profit_loss?: Array<number | string>;
  profit_loss_pct?: Array<number | string>;
  base_value?: number | string;
  timeframe?: string;
};

export type PortfolioRange = "1D" | "1W" | "1M" | "3M" | "1Y" | "ALL";

export type PortfolioHistoryPeriod = "1D" | "1W" | "1M" | "3M" | "6M" | "1A" | "all";
export type PortfolioHistoryTimeframe = "1Min" | "5Min" | "15Min" | "1H" | "1D";

export type ParsedOptionSymbol = {
  underlying: string;
  expiration: string;
  type: "call" | "put";
  strike: number;
};

export type Position = {
  symbol: string;
  assetClass: "stocks" | "crypto" | "options";
  option?: ParsedOptionSymbol;
  qty: number;
  avgEntryPrice: number;
  currentPrice: number;
  marketValue: number;
  todayPl: number;
  todayPlPercent: number;
  totalPl: number;
  totalPlPercent: number;
  dayChange: number;
};

export type AlpacaPositionResponse = {
  asset_id: string;
  symbol: string;
  exchange: string;
  asset_class: "us_equity" | "crypto" | string;
  asset_marginable: boolean;
  qty: string;
  avg_entry_price: string;
  side: "long" | "short";
  market_value: string;
  cost_basis: string;
  unrealized_pl: string;
  unrealized_plpc: string;
  unrealized_intraday_pl: string;
  unrealized_intraday_plpc: string;
  current_price: string;
  lastday_price: string;
  change_today: string;
};

export type OrderSide = "buy" | "sell";
export type OrderType = "market" | "limit" | "stop" | "stop_limit" | "trailing_stop";
export type TimeInForce = "day" | "gtc" | "opg" | "cls" | "ioc" | "fok";
export type OrderStatus =
  | "new"
  | "partially_filled"
  | "filled"
  | "done_for_day"
  | "canceled"
  | "expired"
  | "replaced"
  | "pending_cancel"
  | "pending_replace"
  | "accepted"
  | "pending_new"
  | "accepted_for_bidding"
  | "stopped"
  | "rejected"
  | "suspended"
  | "calculated"
  | "all"
  | "open"
  | "closed";

export type GetOrdersParams = {
  status?: "open" | "closed" | "all";
  limit?: number;
  after?: string;
  until?: string;
  direction?: "asc" | "desc";
};

export type PlaceOrderInput = {
  symbol: string;
  qty?: string | number;
  notional?: string | number;
  side: OrderSide;
  type: OrderType;
  time_in_force: TimeInForce;
  limit_price?: string | number;
  stop_price?: string | number;
};

export type PlaceOptionOrderInput = {
  option_symbol: string;
  qty: string | number;
  side: OrderSide;
  type: Extract<OrderType, "market" | "limit">;
  time_in_force: Extract<TimeInForce, "day" | "gtc">;
  limit_price?: string | number;
};

export type AlpacaOrder = {
  id: string;
  client_order_id: string;
  created_at: string;
  updated_at: string | null;
  submitted_at: string | null;
  filled_at: string | null;
  expired_at: string | null;
  canceled_at: string | null;
  failed_at: string | null;
  replaced_at: string | null;
  replaced_by: string | null;
  replaces: string | null;
  asset_id: string;
  symbol: string;
  option_symbol?: string | null;
  asset_class: string;
  notional: string | null;
  qty: string | null;
  filled_qty: string;
  filled_avg_price: string | null;
  order_class: string;
  order_type: OrderType;
  type: OrderType;
  side: OrderSide;
  time_in_force: TimeInForce;
  limit_price: string | null;
  stop_price: string | null;
  status: OrderStatus;
  extended_hours: boolean;
  legs?: AlpacaOrder[];
};

export type AlpacaOptionContract = {
  id: string;
  symbol: string;
  name: string;
  status: string;
  tradable: boolean;
  expiration_date: string;
  root_symbol?: string;
  underlying_symbol: string;
  underlying_asset_id?: string;
  type: "call" | "put";
  style?: string;
  strike_price: string;
  size?: string;
  open_interest?: string;
  open_interest_date?: string;
  close_price?: string;
  close_price_date?: string;
};

export type OptionContract = {
  id: string;
  symbol: string;
  name: string;
  underlying: string;
  expiration: string;
  type: "call" | "put";
  strike: number;
  size: number;
  openInterest: number;
  closePrice: number;
  tradable: boolean;
};

export type OptionGreeks = {
  delta: number | null;
  gamma: number | null;
  theta: number | null;
  vega: number | null;
  rho: number | null;
};

export type OptionSnapshot = {
  symbol: string;
  bidPrice: number;
  askPrice: number;
  bidSize: number;
  askSize: number;
  lastPrice: number;
  lastSize: number;
  volume: number;
  openInterest: number;
  impliedVolatility: number | null;
  greeks: OptionGreeks;
  timestamp: string | null;
};

export type AlpacaOptionSnapshotResponse = {
  snapshots?: Record<string, AlpacaOptionSnapshot>;
  next_page_token?: string | null;
};

export type AlpacaOptionChainResponse = {
  snapshots?: Record<string, AlpacaOptionSnapshot>;
  next_page_token?: string | null;
};

export type AlpacaOptionSnapshot = {
  latestQuote?: {
    t?: string;
    bp?: number;
    ap?: number;
    bs?: number;
    as?: number;
  };
  latestTrade?: {
    t?: string;
    p?: number;
    s?: number;
  };
  greeks?: Partial<Record<keyof OptionGreeks, number>>;
  impliedVolatility?: number;
  openInterest?: number;
  dailyBar?: {
    v?: number;
  };
};

export type AlpacaCancelOrderResponse = {
  id: string;
  status: number;
  body?: unknown;
};

export type AlpacaAsset = {
  id: string;
  class: "us_equity" | "crypto" | string;
  exchange: string;
  symbol: string;
  name: string;
  status: "active" | "inactive" | string;
  tradable: boolean;
  marginable: boolean;
  shortable: boolean;
  easy_to_borrow: boolean;
  fractionable: boolean;
  min_order_size?: string;
  min_trade_increment?: string;
  price_increment?: string;
};

export type SearchAsset = AlpacaAsset;

export type GetBarsParams = {
  timeframe: string;
  start?: string;
  end?: string;
  limit?: number;
};

export type AlpacaBar = {
  t: string;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
  n?: number;
  vw?: number;
};

export type NormalizedBar = {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};

export type AlpacaBarsResponse = {
  bars?: AlpacaBar[];
  next_page_token?: string | null;
};

export type AlpacaQuote = {
  t: string;
  ax?: string;
  ap: number;
  as: number;
  bx?: string;
  bp: number;
  bs: number;
  c?: string[];
  z?: string;
};

export type AlpacaTrade = {
  t: string;
  x?: string;
  p: number;
  s: number;
  c?: string[];
  i?: number;
  z?: string;
};

export type LatestQuote = {
  symbol: string;
  bidPrice: number;
  askPrice: number;
  bidSize: number;
  askSize: number;
  timestamp: string;
};

export type LatestTrade = {
  symbol: string;
  price: number;
  size: number;
  timestamp: string;
};

export type MarketCalendarParams = {
  start?: string;
  end?: string;
};

export type MarketCalendarDay = {
  date: string;
  open: string;
  close: string;
  session_open?: string;
  session_close?: string;
};

export type MarketClock = {
  timestamp: string;
  is_open: boolean;
  next_open: string;
  next_close: string;
};
