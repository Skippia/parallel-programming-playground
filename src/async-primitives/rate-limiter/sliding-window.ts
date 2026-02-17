/**
 * Sliding Window Rate Limiter
 *
 * Tracks timestamps of recent requests. A new request is allowed only
 * if fewer than `maxRequests` have occurred in the last `windowMs` milliseconds.
 *
 * Properties:
 * - No bursts: strictly enforces max N requests per window
 * - More predictable than token bucket but less flexible
 * - Used by: GitHub API, many REST APIs with X-RateLimit-* headers
 *
 * Trade-off vs Token Bucket:
 * - Sliding Window: strict limit, no burst tolerance
 * - Token Bucket: allows short bursts, smoother long-term rate
 */

export class SlidingWindowRateLimiter {
  private timestamps: number[] = []
  private waitQueue: Array<() => void> = []
  private timer: ReturnType<typeof setInterval>

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
  ) {
    // ? Periodically clean old timestamps and wake waiters
    this.timer = setInterval(() => this.cleanup(), Math.min(windowMs / 4, 100))
  }

  private cleanup(): void {
    const cutoff = Date.now() - this.windowMs
    // Remove expired timestamps
    while (this.timestamps.length > 0 && this.timestamps[0] <= cutoff) {
      this.timestamps.shift()
    }

    // Wake waiters if slots freed up
    while (this.timestamps.length < this.maxRequests && this.waitQueue.length > 0) {
      this.timestamps.push(Date.now())
      const next = this.waitQueue.shift()!
      next()
    }
  }

  async acquire(): Promise<void> {
    this.cleanup()

    if (this.timestamps.length < this.maxRequests) {
      this.timestamps.push(Date.now())
      return
    }

    return new Promise<void>((resolve) => {
      this.waitQueue.push(resolve)
    })
  }

  tryAcquire(): boolean {
    this.cleanup()
    if (this.timestamps.length < this.maxRequests) {
      this.timestamps.push(Date.now())
      return true
    }
    return false
  }

  get currentCount(): number {
    this.cleanup()
    return this.timestamps.length
  }

  destroy(): void {
    clearInterval(this.timer)
  }
}
