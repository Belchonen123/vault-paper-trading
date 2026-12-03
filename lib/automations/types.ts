export type AutomationStatus = "active" | "paused";

export type AutomationTrigger =
  | { type: "schedule"; schedule: "daily" | "weekly" | "market_open" | "market_close"; time?: string; day?: string }
  | { type: "price_event"; symbol: string; field: "price" | "day_change_percent"; operator: "above" | "below" | "moves_more_than"; value: number }
  | { type: "position_event"; symbol: string; event: "opened" | "closed" | "pnl_crosses"; value?: number }
  | { type: "account_event"; field: "cash" | "buying_power" | "equity"; operator: "above" | "below"; value: number }
  | { type: "news_event"; symbol: string; keyword: string };

export type AutomationCondition =
  | { id: string; type: "price"; symbol: string; operator: ">" | "<" | "=" | "between"; value: number; value2?: number }
  | { id: string; type: "indicator"; symbol: string; indicator: "rsi" | "sma" | "bollinger"; operator: ">" | "<"; value: number; period: number }
  | { id: string; type: "position"; symbol: string; operator: "own" | "not_own" | "qty_above" | "pnl_above" | "pnl_below"; value?: number }
  | { id: string; type: "time"; operator: "market_hours" | "day_of_week" | "before" | "after"; value?: string }
  | { id: string; type: "account"; field: "cash" | "buying_power" | "equity"; operator: ">" | "<"; value: number };

export type ConditionLogic = "AND" | "OR";

export type AutomationAction =
  | { id: string; type: "order"; side: "buy" | "sell"; symbol: string; quantityType: "shares" | "notional" | "percent_position"; value: number }
  | { id: string; type: "flatten"; symbol: string }
  | { id: string; type: "price_alert"; symbol: string; condition: "above" | "below" | "change_percent"; value: number }
  | { id: string; type: "notification"; title: string; body: string }
  | { id: string; type: "pause_automation"; automationId?: string; target: "self" | "other" };

export type AutomationConfig = {
  _id?: string;
  userId?: string;
  name: string;
  status: AutomationStatus;
  trigger: AutomationTrigger;
  conditions: AutomationCondition[];
  conditionLogic: ConditionLogic;
  actions: AutomationAction[];
  dailyOrderLimit: number;
  maxOrderNotional: number;
  public: boolean;
  lastRun?: number;
  runCount: number;
  createdAt: number;
};

export type AutomationRunResult = {
  triggerFired: boolean;
  conditionsMet: boolean;
  summary: string;
  actionResults: Array<{ actionId: string; ok: boolean; message: string }>;
};

export type AutomationMarketContext = {
  prices: Record<string, { price: number; dayChangePercent: number; rsi?: number; sma?: number }>;
  positions: Record<string, { qty: number; marketValue: number; unrealizedPlPercent: number }>;
  account: { cash: number; buyingPower: number; equity: number };
  now: string;
  marketOpen: boolean;
  newsKeywords?: Record<string, string[]>;
};
