import "server-only";

import type {
  AutomationAction,
  AutomationConfig,
  AutomationCondition,
  AutomationMarketContext,
  AutomationRunResult,
  AutomationTrigger,
} from "@/lib/automations/types";
import { automationPreview } from "@/lib/automations/preview";

export function evaluateAutomation(
  automation: AutomationConfig,
  context: AutomationMarketContext,
  options: { forceTrigger?: boolean; execute?: boolean } = {},
): AutomationRunResult {
  const triggerFired = options.forceTrigger || evaluateTrigger(automation.trigger, context);
  if (!triggerFired) {
    return { triggerFired, conditionsMet: false, summary: "Trigger did not fire.", actionResults: [] };
  }

  const conditionResults = automation.conditions.map((condition) => evaluateCondition(condition, context));
  const conditionsMet = automation.conditions.length === 0
    ? true
    : automation.conditionLogic === "AND"
      ? conditionResults.every(Boolean)
      : conditionResults.some(Boolean);

  if (!conditionsMet) {
    return { triggerFired, conditionsMet, summary: "Trigger fired, but conditions were not met.", actionResults: [] };
  }

  return {
    triggerFired,
    conditionsMet,
    summary: automationPreview(automation),
    actionResults: automation.actions.map((action) => previewAction(action, context, automation)),
  };
}

export function evaluateTrigger(trigger: AutomationTrigger, context: AutomationMarketContext) {
  if (trigger.type === "schedule") {
    const now = new Date(context.now);
    if (trigger.schedule === "market_open" || trigger.schedule === "market_close") return context.marketOpen;
    if (trigger.schedule === "weekly" && trigger.day && !sameDay(now, trigger.day)) return false;
    return matchesMinute(now, trigger.time ?? "09:30");
  }
  if (trigger.type === "price_event") {
    const price = context.prices[trigger.symbol];
    if (!price) return false;
    const value = trigger.field === "price" ? price.price : price.dayChangePercent;
    if (trigger.operator === "above") return value > trigger.value;
    if (trigger.operator === "below") return value < trigger.value;
    return Math.abs(value) > Math.abs(trigger.value);
  }
  if (trigger.type === "position_event") {
    const position = context.positions[trigger.symbol];
    if (trigger.event === "opened") return Boolean(position && position.qty > 0);
    if (trigger.event === "closed") return !position || position.qty <= 0;
    return Boolean(position && trigger.value !== undefined && position.unrealizedPlPercent >= trigger.value);
  }
  if (trigger.type === "account_event") {
    const value = accountValue(context, trigger.field);
    return trigger.operator === "above" ? value > trigger.value : value < trigger.value;
  }
  return Boolean(context.newsKeywords?.[trigger.symbol]?.some((keyword) => keyword.toLowerCase().includes(trigger.keyword.toLowerCase())));
}

export function evaluateCondition(condition: AutomationCondition, context: AutomationMarketContext) {
  if (condition.type === "price") {
    const price = context.prices[condition.symbol];
    if (!price) return false;
    if (condition.operator === ">") return price.price > condition.value;
    if (condition.operator === "<") return price.price < condition.value;
    if (condition.operator === "=") return Math.abs(price.price - condition.value) < 0.01;
    return price.price >= condition.value && price.price <= (condition.value2 ?? condition.value);
  }
  if (condition.type === "indicator") {
    const price = context.prices[condition.symbol];
    const value = condition.indicator === "rsi" ? price?.rsi : price?.sma;
    if (value === undefined) return false;
    return condition.operator === ">" ? value > condition.value : value < condition.value;
  }
  if (condition.type === "position") {
    const position = context.positions[condition.symbol];
    if (condition.operator === "own") return Boolean(position && position.qty > 0);
    if (condition.operator === "not_own") return !position || position.qty <= 0;
    if (!position) return false;
    if (condition.operator === "qty_above") return position.qty > (condition.value ?? 0);
    if (condition.operator === "pnl_above") return position.unrealizedPlPercent > (condition.value ?? 0);
    return position.unrealizedPlPercent < (condition.value ?? 0);
  }
  if (condition.type === "time") {
    const now = new Date(context.now);
    if (condition.operator === "market_hours") return context.marketOpen;
    if (condition.operator === "day_of_week") return condition.value ? sameDay(now, condition.value) : false;
    if (condition.operator === "before") return minutes(now) < minutesFromString(condition.value ?? "16:00");
    return minutes(now) > minutesFromString(condition.value ?? "09:30");
  }
  const value = accountValue(context, condition.field);
  return condition.operator === ">" ? value > condition.value : value < condition.value;
}

function previewAction(action: AutomationAction, context: AutomationMarketContext, automation: AutomationConfig) {
  if (action.type === "order") {
    const price = context.prices[action.symbol]?.price ?? 0;
    const notional = action.quantityType === "notional"
      ? action.value
      : action.quantityType === "percent_position"
        ? (context.positions[action.symbol]?.marketValue ?? 0) * (action.value / 100)
        : action.value * price;
    if (notional > automation.maxOrderNotional) {
      return { actionId: action.id, ok: false, message: `Blocked by max order cap $${automation.maxOrderNotional}.` };
    }
    return { actionId: action.id, ok: true, message: `${action.side} ${action.symbol} estimated notional $${notional.toFixed(2)}.` };
  }
  if (action.type === "flatten") return { actionId: action.id, ok: true, message: `Flatten ${action.symbol} position.` };
  if (action.type === "price_alert") return { actionId: action.id, ok: true, message: `Create ${action.symbol} price alert.` };
  if (action.type === "notification") return { actionId: action.id, ok: true, message: `Send notification: ${action.title}.` };
  return { actionId: action.id, ok: true, message: `Pause ${action.target} automation.` };
}

function accountValue(context: AutomationMarketContext, field: "cash" | "buying_power" | "equity") {
  if (field === "cash") return context.account.cash;
  if (field === "buying_power") return context.account.buyingPower;
  return context.account.equity;
}

function matchesMinute(now: Date, time: string) {
  return minutes(now) === minutesFromString(time);
}

function minutes(now: Date) {
  return now.getHours() * 60 + now.getMinutes();
}

function minutesFromString(time: string) {
  const [hour, minute] = time.split(":").map(Number);
  return (hour || 0) * 60 + (minute || 0);
}

function sameDay(now: Date, day: string) {
  return now.toLocaleDateString("en-US", { weekday: "long" }).toLowerCase() === day.toLowerCase();
}
