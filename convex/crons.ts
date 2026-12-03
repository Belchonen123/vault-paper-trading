import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval("evaluate price alerts", { seconds: 30 }, internal.notifications.evaluatePriceAlerts, {});
crons.daily("check portfolio milestones", { hourUTC: 22, minuteUTC: 0 }, internal.notifications.checkPortfolioMilestones, {});
crons.interval("synthetic production monitor", { minutes: 5 }, internal.monitoring.runSyntheticMonitor, {});
crons.daily("calculate daily cost snapshot", { hourUTC: 23, minuteUTC: 45 }, internal.monitoring.calculateDailyCosts, {});
crons.interval("evaluate automations", { seconds: 60 }, internal.automations.evaluateActiveAutomations, {});
crons.daily("generate morning AI briefings", { hourUTC: 11, minuteUTC: 0 }, internal.briefings.generateDailyBriefings, {});
crons.daily("email morning AI briefings", { hourUTC: 11, minuteUTC: 30 }, internal.briefings.sendDailyBriefingEmails, {});
crons.interval("check smart briefing triggers", { minutes: 30 }, internal.briefings.generateSmartTriggerBriefing, { reason: "major_market_move" });
crons.interval("evaluate Bot Lab bots", { minutes: 1 }, internal.bots.evaluateRunningBots, {});
crons.daily("snapshot Bot Lab bots", { hourUTC: 20, minuteUTC: 30 }, internal.bots.snapshotBots, {});
crons.daily("reconcile Bot Lab accounting", { hourUTC: 21, minuteUTC: 15 }, internal.bots.reconcileBots, {});
crons.daily("write Bot Lab daily summary", { hourUTC: 21, minuteUTC: 0 }, internal.bots.generateDailySummary, {});
crons.cron("run autopilot experiments", "15 20 * * 1-5", internal.autopilot.triggerDailyRun, {});

export default crons;
