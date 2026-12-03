/**
 * The one place the app names its AI models.
 *
 * ASSISTANT_MODEL answers portfolio questions, where the quality of the answer
 * is the product. FAST_MODEL handles short, high-volume or background work
 * (quick questions, the health check, fallbacks). Both can be overridden with
 * an environment variable without a code change.
 *
 * Convex functions cannot import from `lib/`, so `convex/aiModels.ts` repeats
 * the fast model; keep the two in step.
 */
export const ASSISTANT_MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
export const FAST_MODEL = process.env.ANTHROPIC_FAST_MODEL || "claude-haiku-5-5";

/**
 * Thinking is on by default on both models and counts toward `max_tokens`,
 * so the cap leaves room for it on top of a chat-length reply.
 */
export const CHAT_MAX_TOKENS = 4096;

/** Shown when the model declines a request (`stop_reason: "refusal"`). */
export const REFUSAL_MESSAGE =
  "I can't help with that request. I can explain this portfolio, its positions and P&L, or a financial concept.";
