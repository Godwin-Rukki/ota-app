/**
 * Simple in-memory per-user rate limiter.
 * Works within a single serverless instance's warm window.
 * Per the spec: "Rate limit AI routes per user."
 */

interface Window {
  count: number;
  resetAt: number;
}

const store = new Map<string, Window>();

const WINDOW_MS = 60_000;

/** Returns true if the request is allowed, false if the user is over the limit. */
export function checkRateLimit(userId: string, limitPerMinute: number): boolean {
  const now = Date.now();
  const existing = store.get(userId);

  if (!existing || now >= existing.resetAt) {
    store.set(userId, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }

  if (existing.count >= limitPerMinute) return false;

  existing.count += 1;
  return true;
}
