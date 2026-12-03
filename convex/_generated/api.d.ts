/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as admin from "../admin.js";
import type * as aiModels from "../aiModels.js";
import type * as assistant from "../assistant.js";
import type * as automations from "../automations.js";
import type * as autopilot from "../autopilot.js";
import type * as backtests from "../backtests.js";
import type * as bots from "../bots.js";
import type * as briefings from "../briefings.js";
import type * as crons from "../crons.js";
import type * as monitoring from "../monitoring.js";
import type * as notifications from "../notifications.js";
import type * as watchlist from "../watchlist.js";
import type * as watchlists from "../watchlists.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  admin: typeof admin;
  aiModels: typeof aiModels;
  assistant: typeof assistant;
  automations: typeof automations;
  autopilot: typeof autopilot;
  backtests: typeof backtests;
  bots: typeof bots;
  briefings: typeof briefings;
  crons: typeof crons;
  monitoring: typeof monitoring;
  notifications: typeof notifications;
  watchlist: typeof watchlist;
  watchlists: typeof watchlists;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
