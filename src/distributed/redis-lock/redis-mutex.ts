/**
 * Distributed Mutex using Redis (SET NX EX pattern)
 *
 * In a distributed system (multiple Node.js instances), you can't use
 * in-process mutexes or SharedArrayBuffer. You need an external coordinator.
 *
 * Redis SET NX EX pattern:
 *   SET key owner NX EX ttl
 *   - NX = only set if key doesn't exist (atomic lock acquire)
 *   - EX = auto-expire after TTL (prevents deadlock if holder crashes)
 *
 * Auto-renewal (watchdog):
 *   While the lock is held, a timer extends the TTL periodically.
 *   This prevents expiration during long operations while still
 *   auto-releasing if the process dies (timer stops = TTL expires).
 *
 * This is a simplified single-instance Redis lock.
 * For production, consider Redlock (multi-instance) from redis.io/docs.
 *
 * Requires: `ioredis` package
 */

import type Redis from 'ioredis'

// ? Lua scripts for atomic Redis operations (redis.eval runs Lua server-side, NOT JS eval)
const RELEASE_SCRIPT = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("del", KEYS[1])
else
  return 0
end
`

const RENEW_SCRIPT = `
if redis.call("get", KEYS[1]) == ARGV[1] then
  return redis.call("pexpire", KEYS[1], ARGV[2])
else
  return 0
end
`

export class RedisMutex {
  private renewalTimer: ReturnType<typeof setInterval> | null = null
  private readonly owner: string

  constructor(
    private readonly redis: Redis,
    private readonly key: string,
    private readonly ttlMs: number = 10_000,
  ) {
    // ? Unique owner ID to prevent releasing someone else's lock
    this.owner = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  }

  /**
   * Try to acquire the lock. Retries with exponential backoff.
   */
  async acquire(timeoutMs: number = 30_000): Promise<boolean> {
    const deadline = Date.now() + timeoutMs
    let backoff = 50

    while (Date.now() < deadline) {
      // SET key owner NX PX ttlMs
      const result = await this.redis.set(this.key, this.owner, 'PX', this.ttlMs, 'NX')

      if (result === 'OK') {
        this.startRenewal()
        return true
      }

      // ? Exponential backoff with jitter
      await new Promise((r) => setTimeout(r, backoff + Math.random() * backoff))
      backoff = Math.min(backoff * 2, 1000)
    }

    return false // timeout
  }

  /**
   * Release the lock. Uses Lua script for atomic check-and-delete.
   * Only deletes if we're still the owner — prevents releasing someone else's lock.
   */
  async release(): Promise<boolean> {
    this.stopRenewal()

    // redis.eval() executes a Lua script on the Redis server atomically
    const result = await this.redis.eval(RELEASE_SCRIPT, 1, this.key, this.owner)
    return result === 1
  }

  /**
   * Execute fn while holding the lock. Auto-releases on completion or error.
   */
  async runExclusive<T>(fn: () => Promise<T>, timeoutMs?: number): Promise<T> {
    const acquired = await this.acquire(timeoutMs)
    if (!acquired) throw new Error(`Failed to acquire lock "${this.key}" within timeout`)

    try {
      return await fn()
    } finally {
      await this.release()
    }
  }

  /**
   * Watchdog: periodically extend TTL while lock is held.
   * If the process crashes, the timer stops and TTL expires naturally.
   */
  private startRenewal(): void {
    const interval = Math.floor(this.ttlMs / 3) // renew at 1/3 of TTL

    this.renewalTimer = setInterval(async () => {
      try {
        // Only renew if we're still the owner (atomic Lua check)
        const result = await this.redis.eval(RENEW_SCRIPT, 1, this.key, this.owner, this.ttlMs.toString())
        if (result === 0) {
          this.stopRenewal()
        }
      } catch {
        this.stopRenewal()
      }
    }, interval)
  }

  private stopRenewal(): void {
    if (this.renewalTimer) {
      clearInterval(this.renewalTimer)
      this.renewalTimer = null
    }
  }
}
