/**
 * Server-side checks for an order ticket before it is sent to Alpaca.
 * The browser form already guards these; the API must not rely on that.
 */
export type OrderRequestBody = {
  symbol?: unknown;
  optionSymbol?: unknown;
  side?: unknown;
  orderType?: unknown;
  timeInForce?: unknown;
  qty?: unknown;
  notional?: unknown;
  limit_price?: unknown;
  availableBuyingPower?: unknown;
};

export type ValidatedOrder = {
  symbol: string;
  optionSymbol?: string;
  side: "buy" | "sell";
  orderType: "market" | "limit";
  timeInForce: "day" | "ioc" | "gtc";
  qty?: string;
  notional?: string;
  limitPrice?: string;
};

export type OrderValidation =
  | { ok: true; order: ValidatedOrder }
  | { ok: false; message: string };

const STOCK_SYMBOL = /^[A-Z]{1,5}(\.[A-Z]{1,2})?$/;
const CRYPTO_SYMBOL = /^[A-Z]{2,6}[-/]USD[TC]?$/;
// OCC option symbol: root, yymmdd, C or P, strike x 1000 padded to 8 digits.
const OPTION_SYMBOL = /^[A-Z]{1,6}\d{6}[CP]\d{8}$/;
const MAX_QUANTITY = 1_000_000;
const MAX_NOTIONAL = 10_000_000;

export function validateOrderRequest(body: OrderRequestBody): OrderValidation {
  const side = body.side ?? "buy";
  if (side !== "buy" && side !== "sell") {
    return fail("Side must be buy or sell.");
  }

  const orderType = body.orderType ?? "market";
  if (orderType !== "market" && orderType !== "limit") {
    return fail("Order type must be market or limit.");
  }

  const timeInForce = body.timeInForce ?? "day";
  if (timeInForce !== "day" && timeInForce !== "ioc" && timeInForce !== "gtc") {
    return fail("Time in force must be day, ioc or gtc.");
  }

  const qty = positiveNumber(body.qty, MAX_QUANTITY);
  const notional = positiveNumber(body.notional, MAX_NOTIONAL);
  const limitPrice = positiveNumber(body.limit_price, MAX_NOTIONAL);

  if (qty === "invalid") return fail("Quantity must be a positive number.");
  if (notional === "invalid") return fail("Dollar amount must be a positive number.");
  if (orderType === "limit" && (limitPrice === "invalid" || limitPrice === undefined)) {
    return fail("A limit order needs a positive limit price.");
  }

  const optionSymbol = text(body.optionSymbol).toUpperCase();
  if (optionSymbol) {
    if (!OPTION_SYMBOL.test(optionSymbol)) {
      return fail("That option contract symbol is not valid.");
    }

    return {
      ok: true,
      order: {
        symbol: optionSymbol,
        optionSymbol,
        side,
        orderType,
        timeInForce: timeInForce === "gtc" ? "gtc" : "day",
        qty: qty ?? "1",
        limitPrice: orderType === "limit" ? (limitPrice as string) : undefined,
      },
    };
  }

  const symbol = text(body.symbol).toUpperCase();
  if (!STOCK_SYMBOL.test(symbol) && !CRYPTO_SYMBOL.test(symbol)) {
    return fail("Enter a valid stock or crypto symbol.");
  }

  if (qty === undefined && notional === undefined) {
    return fail("Enter a quantity or a dollar amount.");
  }
  if (qty !== undefined && notional !== undefined) {
    return fail("Send a quantity or a dollar amount, not both.");
  }
  if (notional !== undefined && orderType === "limit") {
    return fail("Dollar-amount orders must be market orders.");
  }

  return {
    ok: true,
    order: {
      symbol,
      side,
      orderType,
      timeInForce,
      qty,
      notional,
      limitPrice: orderType === "limit" ? (limitPrice as string) : undefined,
    },
  };
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

/** Returns the value as a clean string, undefined when absent, or "invalid". */
function positiveNumber(value: unknown, max: number): string | undefined | "invalid" {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string" && typeof value !== "number") return "invalid";

  const raw = String(value).trim();
  if (!/^\d+(\.\d+)?(e-?\d+)?$/i.test(raw)) return "invalid";

  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > max) return "invalid";

  return raw;
}

function fail(message: string): OrderValidation {
  return { ok: false, message };
}
