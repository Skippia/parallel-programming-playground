/**
 * Demo: Two "instances" competing for a distributed Redis lock.
 *
 * Simulates two Node.js instances (async tasks) trying to perform
 * an exclusive operation (e.g., cron job, migration, leader election).
 *
 * Prerequisites:
 *   1. Redis running locally: docker run -d -p 6379:6379 redis
 *   2. Install: npm install ioredis
 *   3. Run: npx tsx src/distributed/redis-lock/demo.ts
 */

import Redis from 'ioredis'
import { RedisMutex } from './redis-mutex.js'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function main() {
  const redis = new Redis({ host: '127.0.0.1', port: 6379, lazyConnect: true })

  try {
    await redis.connect()
    console.log('Connected to Redis\n')
  } catch {
    console.error('Failed to connect to Redis. Make sure Redis is running:')
    console.error('  docker run -d -p 6379:6379 redis\n')
    process.exit(1)
  }

  const LOCK_KEY = 'demo:distributed-lock'

  async function instance(name: string, workDurationMs: number) {
    const mutex = new RedisMutex(redis, LOCK_KEY, 5000)

    console.log(`[${name}] Trying to acquire lock...`)
    const acquired = await mutex.acquire(10_000)

    if (!acquired) {
      console.log(`[${name}] Failed to acquire lock (timeout)`)
      return
    }

    console.log(`[${name}] Lock acquired! Doing exclusive work for ${workDurationMs}ms...`)
    await sleep(workDurationMs)
    console.log(`[${name}] Work done. Releasing lock...`)

    const released = await mutex.release()
    console.log(`[${name}] Lock released: ${released}`)
  }

  console.log('=== Distributed Lock Demo ===')
  console.log('Two instances competing for the same lock\n')

  // Both instances start at the same time; one gets the lock first
  await Promise.all([
    instance('Instance-A', 2000),
    instance('Instance-B', 1000),
  ])

  console.log('\n--- runExclusive() convenience method ---\n')

  const mutex = new RedisMutex(redis, 'demo:exclusive-lock', 5000)
  const result = await mutex.runExclusive(async () => {
    console.log('Inside exclusive section...')
    await sleep(500)
    return 42
  })
  console.log(`runExclusive returned: ${result}`)

  await redis.quit()
  console.log('\nDone!')
}

main()
