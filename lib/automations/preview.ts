import type { AutomationAction, AutomationCondition, AutomationConfig, AutomationTrigger } from "@/lib/automations/types";

export function automationPreview(automation: Pick<AutomationConfig, "trigger" | "conditions" | "conditionLogic" | "actions">) {
  const conditions = automation.conditions.length
    ? automation.conditions.map(conditionSummary).join(` ${automation.conditionLogic} `)
    : "no extra conditions";
  const actions = automation.actions.map(actionSummary).join(", ");

  return `When ${triggerSummary(automation.trigger)}, if ${conditions}, do ${actions}.`;
}

export function triggerSummary(trigger: AutomationTrigger) {
  if (trigger.type === "schedule") {
    if (trigger.schedule === "market_open") return "the market opens";
    if (trigger.schedule === "market_close") return "the market closes";
    return `${trigger.schedule} at ${trigger.time ?? "09:30"}${trigger.day ? ` on ${trigger.day}` : ""}`;
  }
  if (trigger.type === "price_event") {
    return `${trigger.symbol} ${trigger.field === "price" ? "price" : "daily change"} ${trigger.operator.replaceAll("_", " ")} ${trigger.value}${trigger.field === "day_change_percent" ? "%" : ""}`;
  }
  if (trigger.type === "position_event") return `${trigger.symbol} position ${trigger.event.replaceAll("_", " ")}${trigger.value ? ` ${trigger.value}%` : ""}`;
  if (trigger.type === "account_event") return `account ${trigger.field} ${trigger.operator} $${trigger.value}`;
  return `news for ${trigger.symbol} mentions "${trigger.keyword}"`;
}

export function conditionSummary(condition: AutomationCondition) {
  if (condition.type === "price") return `${condition.symbol} price ${condition.operator} ${condition.value}${condition.operator === "between" ? ` and ${condition.value2}` : ""}`;
  if (condition.type === "indicator") return `${condition.symbol} ${condition.indicator.toUpperCase()}(${condition.period}) ${condition.operator} ${condition.value}`;
  if (condition.type === "position") return `${condition.operator.replaceAll("_", " ")} ${condition.symbol}${condition.value ? ` ${condition.value}` : ""}`;
  if (condition.type === "time") return `time is ${condition.operator.replaceAll("_", " ")}${condition.value ? ` ${condition.value}` : ""}`;
  return `account ${condition.field} ${condition.operator} $${condition.value}`;
}

export function actionSummary(action: AutomationAction) {
  if (action.type === "order") {
    const amount = action.quantityType === "notional" ? `$${action.value}` : action.quantityType === "percent_position" ? `${action.value}% of position` : `${action.value} shares`;
    return `${action.side} ${amount} of ${action.symbol}`;
  }
  if (action.type === "flatten") return `flatten ${action.symbol}`;
  if (action.type === "price_alert") return `set ${action.symbol} alert ${action.condition} ${action.value}`;
  if (action.type === "notification") return `send notification "${action.title}"`;
  return `pause ${action.target === "self" ? "this automation" : "another automation"}`;
}
