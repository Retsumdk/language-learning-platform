import type { RequestHandler } from "express";
import { AppError } from "../utils/errors.js";

interface Bucket {
  count: number;
  resetAt: number;
}

export interface RateLimitOptions {
  windowMs: number;
  max: number;
  /** Injectable so tests can advance time instead of sleeping. */
  now?: () => number;
  key?: (ip: string, path: string) => string;
}

/**
 * Fixed-window limiter, in memory, per process. Enough for the MVP's login/register
 * protection and deterministic under test because the clock is injectable.
 */
export function rateLimit(options: RateLimitOptions): RequestHandler & { reset(): void } {
  const buckets = new Map<string, Bucket>();
  const now = options.now ?? (() => Date.now());
  const keyOf = options.key ?? ((ip, path) => `${path}:${ip}`);

  const middleware = ((req, _res, next) => {
    const t = now();
    const key = keyOf(req.ip ?? req.socket.remoteAddress ?? "unknown", req.path);
    const existing = buckets.get(key);
    if (!existing || existing.resetAt <= t) {
      buckets.set(key, { count: 1, resetAt: t + options.windowMs });
      next();
      return;
    }
    existing.count += 1;
    if (existing.count > options.max) {
      const seconds = Math.max(1, Math.ceil((existing.resetAt - t) / 1000));
      next(AppError.tooMany(`Too many attempts. Try again in ${seconds} seconds.`));
      return;
    }
    next();
  }) as RequestHandler & { reset(): void };

  middleware.reset = () => buckets.clear();
  return middleware;
}
