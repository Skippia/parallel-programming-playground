/**
 * Demo: fetch N URLs with bounded concurrency (like p-limit).
 *
 * Without semaphore: all 10 requests fire simultaneously.
 * With semaphore(3): at most 3 requests run at once.
 */

import { AsyncSemaphore } from './async-semaphore.js'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function fakeFetch(url: string, delayMs: number): Promise<string> {
  const start = Date.now()
  console.log(`  [${start % 100_000}ms] START  ${url}`)
  await sleep(delayMs)
  const end = Date.now()
  console.log(`  [${end % 100_000}ms] DONE   ${url} (${delayMs}ms)`)
  return `Response from ${url}`
}

const urls = Array.from({ length: 10 }, (_, i) => ({
  url: `https://api.example.com/data/${i}`,
  delay: 100 + Math.floor(Math.random() * 200),
}))

async function main() {
  console.log('=== No concurrency limit (all 10 at once) ===')
  const t0 = Date.now()
  await Promise.all(urls.map(({ url, delay }) => fakeFetch(url, delay)))
  console.log(`Total time: ${Date.now() - t0}ms\n`)

  console.log('=== With semaphore (max 3 concurrent) ===')
  const semaphore = new AsyncSemaphore(3)
  const t1 = Date.now()

  await Promise.all(
    urls.map(async ({ url, delay }) => {
      await semaphore.acquire()
      try {
        return await fakeFetch(url, delay)
      } finally {
        semaphore.release()
      }
    }),
  )
  console.log(`Total time: ${Date.now() - t1}ms`)
  console.log(`\n? With semaphore takes longer but prevents overwhelming the target server`)
}

main()
