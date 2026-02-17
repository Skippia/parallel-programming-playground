/**
 * Token Bucket Rate Limiter
 *
 * Classic algorithm: bucket holds up to `capacity` tokens.
 * Tokens are refilled at a constant rate. Each request consumes 1 token.
 * If no tokens available — the caller waits until a token is refilled.
 *
 * Properties:
 * - Allows short bursts (up to `capacity` requests instantly)
 * - Smooths out traffic over time at `refillRate` tokens/interval
 * - Used by: AWS API Gateway, nginx (limit_req with burst)
 */

export class TokenBucket {
  private tokens: number
  private lastRefill: number
  private waitQueue: Array<() => void> = []
  private timer: ReturnType<typeof setInterval>

  constructor(
    private readonly capacity: number,
    private readonly refillRate: number,    // tokens per interval
    private readonly refillIntervalMs: number,
  ) {
    this.tokens = capacity
    this.lastRefill = Date.now()

    // ? Periodically refill and wake up waiters
    this.timer = setInterval(() => this.refill(), refillIntervalMs)
  }

  private refill(): void {
    const now = Date.now()
    const elapsed = now - this.lastRefill
    const tokensToAdd = Math.floor((elapsed / this.refillIntervalMs) * this.refillRate)

    if (tokensToAdd > 0) {
      this.tokens = Math.min(this.capacity, this.tokens + tokensToAdd)
      this.lastRefill = now

      // Wake up waiters while we have tokens
      while (this.tokens > 0 && this.waitQueue.length > 0) {
        this.tokens--
        const next = this.waitQueue.shift()!
        next()
      }
    }
  }

  async acquire(): Promise<void> {
    this.refill()

    if (this.tokens > 0) {
      this.tokens--
      return
    }

    return new Promise<void>((resolve) => {
      this.waitQueue.push(resolve)
    })
  }

  /**
   * Try to acquire without waiting. Returns false if no tokens available.
   */
  tryAcquire(): boolean {
    this.refill()
    if (this.tokens > 0) {
      this.tokens--
      return true
    }
    return false
  }

  destroy(): void {
    clearInterval(this.timer)
  }

  get availableTokens(): number {
    return this.tokens
  }
}
