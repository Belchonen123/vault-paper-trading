/**
 * AI model used by Convex actions (morning briefings, Bot Lab journal).
 * Mirrors FAST_MODEL in `lib/ai/models.ts`; override with ANTHROPIC_FAST_MODEL
 * in the Convex deployment's environment variables.
 */
export const FAST_MODEL = process.env.ANTHROPIC_FAST_MODEL || "claude-haiku-5-5";
