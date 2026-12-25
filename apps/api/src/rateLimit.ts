export type RateLimitResult = {
  allowed: boolean
  retryAfterSeconds: number
}

/**
 * Simple in-memory per-IP fixed-window rate limiter (zero external dependencies).
 * Suitable for single-instance MVP deployments; swap for Redis in multi-node production.
 */
export class RateLimiter {
  private readonly maxRequests: number
  private readonly windowMs: number
  private readonly buckets = new Map<string, { count: number; resetAt: number }>()

  constructor(maxRequests: number, windowMs: number) {
    this.maxRequests = maxRequests
    this.windowMs = windowMs
  }

  check(key: string, nowMs = Date.now()): RateLimitResult {
    const existing = this.buckets.get(key)

    if (!existing || nowMs >= existing.resetAt) {
      this.buckets.set(key, { count: 1, resetAt: nowMs + this.windowMs })
      return { allowed: true, retryAfterSeconds: 0 }
    }

    if (existing.count >= this.maxRequests) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((existing.resetAt - nowMs) / 1000),
      )
      return { allowed: false, retryAfterSeconds }
    }

    existing.count += 1
    return { allowed: true, retryAfterSeconds: 0 }
  }
}
