/**
 * Demo: Token Bucket vs Sliding Window rate limiting
 */

import { TokenBucket } from './token-bucket.js'
import { SlidingWindowRateLimiter } from './sliding-window.js'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function demoTokenBucket() {
  console.log('=== Token Bucket (capacity=5, refill 2 tokens / 500ms) ===\n')

  const bucket = new TokenBucket(5, 2, 500)
  const start = Date.now()

  for (let i = 0; i < 12; i++) {
    await bucket.acquire()
    const elapsed = Date.now() - start
    console.log(`  Request #${i + 1} allowed at ${elapsed}ms`)
  }

  bucket.destroy()
  console.log('\n? First 5 requests are instant (burst), then throttled to ~2 per 500ms\n')
}

async function demoSlidingWindow() {
  console.log('=== Sliding Window (max 3 requests per 1000ms) ===\n')

  const limiter = new SlidingWindowRateLimiter(3, 1000)
  const start = Date.now()

  for (let i = 0; i < 9; i++) {
    await limiter.acquire()
    const elapsed = Date.now() - start
    console.log(`  Request #${i + 1} allowed at ${elapsed}ms`)
  }

  limiter.destroy()
  console.log('\n? Strictly 3 requests per 1s window, no burst allowed\n')
}

async function demoTryAcquire() {
  console.log('=== tryAcquire (non-blocking) ===\n')

  const bucket = new TokenBucket(3, 1, 1000)

  for (let i = 0; i < 6; i++) {
    const allowed = bucket.tryAcquire()
    console.log(`  Request #${i + 1}: ${allowed ? 'ALLOWED' : 'REJECTED (429 Too Many Requests)'}`)
  }

  bucket.destroy()
  console.log('\n? tryAcquire is useful for HTTP middleware: reject immediately instead of queuing')
}

async function main() {
  await demoTokenBucket()
  await demoSlidingWindow()
  await demoTryAcquire()
}

main()
