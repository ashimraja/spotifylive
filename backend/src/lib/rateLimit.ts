import type { RequestHandler } from 'express';
import { ApiError } from './errors.js';

/**
 * Best-effort limit per client address. State is per function instance, so it
 * slows a runaway client down; it is not a security boundary.
 */
export function rateLimit(max: number, windowMs: number): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req, _res, next) => {
    const now = Date.now();
    if (hits.size > 5000) hits.clear();
    const key = req.ip ?? 'unknown';
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      return next(new ApiError(429, 'rate_limited', 'Too many requests. Try again shortly.', new Date(entry.resetAt)));
    }
    next();
  };
}
