/**
 * Lock-free Counter using CAS (Compare-And-Swap)
 *
 * Instead of locking (Mutex.enter/leave) or using Atomics.add(),
 * we use Atomics.compareExchange() in a CAS loop.
 *
 * CAS loop pattern:
 *   1. Read current value
 *   2. Compute new value
 *   3. Try to swap: if current value hasn't changed, swap succeeds
 *   4. If someone else changed it (contention), retry from step 1
 *
 * This is the foundation of lock-free data structures.
 * In practice Atomics.add() is faster for simple increments,
 * but CAS allows arbitrary transformations (not just add).
 *
 * Benchmark below compares:
 *   - Atomics.add (hardware-optimized atomic increment)
 *   - CAS loop (general-purpose lock-free pattern)
 *   - Mutex-based (lock/unlock around regular increment)
 */

import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const __filename_ = fileURLToPath(import.meta.url)
const WORKER_COUNT = 4
const INCREMENTS_PER_WORKER = 1_000_000
const BOOTSTRAP = path.resolve(__filename_, '../../shared/worker-bootstrap.cjs')

// SharedArrayBuffer layout:
//   [0] = CAS counter
//   [1] = Atomics.add counter
//   [2] = Mutex-based counter
//   [3] = Mutex lock (0=unlocked, 1=locked)
const BUFFER_SIZE = 4

if (isMainThread) {
  async function benchmark(label: string, mode: 'cas' | 'atomic-add' | 'mutex') {
    const shared = new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT * BUFFER_SIZE)
    const view = new Int32Array(shared)

    const start = performance.now()

    const workers: Promise<void>[] = []
    for (let i = 0; i < WORKER_COUNT; i++) {
      workers.push(
        new Promise<void>((resolve) => {
          const w = new Worker(BOOTSTRAP, {
            workerData: { workerPath: __filename_, shared, mode, increments: INCREMENTS_PER_WORKER },
          })
          w.on('exit', resolve)
        }),
      )
    }

    await Promise.all(workers)
    const elapsed = (performance.now() - start).toFixed(0)
    const expected = WORKER_COUNT * INCREMENTS_PER_WORKER
    const index = mode === 'cas' ? 0 : mode === 'atomic-add' ? 1 : 2
    const actual = Atomics.load(view, index)
    const correct = actual === expected

    console.log(
      `  ${label.padEnd(20)} | ${elapsed.padStart(6)}ms | ` +
        `result: ${actual} (expected ${expected}) ${correct ? 'OK' : 'MISMATCH!'}`,
    )
  }

  async function main() {
    console.log(`=== Lock-free CAS Counter Benchmark ===`)
    console.log(`Workers: ${WORKER_COUNT}, Increments/worker: ${INCREMENTS_PER_WORKER.toLocaleString()}\n`)

    await benchmark('Atomics.add', 'atomic-add')
    await benchmark('CAS loop', 'cas')
    await benchmark('Mutex-based', 'mutex')

    console.log('\n? Atomics.add is fastest (hardware-optimized)')
    console.log('? CAS loop is slower under contention (retries)')
    console.log('? Mutex is slowest (wait/notify overhead)')
  }

  main()
} else {
  const { shared, mode, increments } = workerData as {
    shared: SharedArrayBuffer
    mode: 'cas' | 'atomic-add' | 'mutex'
    increments: number
  }
  const view = new Int32Array(shared)

  if (mode === 'atomic-add') {
    for (let i = 0; i < increments; i++) {
      Atomics.add(view, 1, 1)
    }
  } else if (mode === 'cas') {
    for (let i = 0; i < increments; i++) {
      // ? CAS loop: retry until our swap succeeds
      while (true) {
        const current = Atomics.load(view, 0)
        const desired = current + 1
        const actual = Atomics.compareExchange(view, 0, current, desired)
        if (actual === current) break // swap succeeded
        // Otherwise someone else changed it — retry
      }
    }
  } else if (mode === 'mutex') {
    const UNLOCKED = 0
    const LOCKED = 1
    for (let i = 0; i < increments; i++) {
      // Spin-lock acquire
      while (Atomics.compareExchange(view, 3, UNLOCKED, LOCKED) !== UNLOCKED) {
        Atomics.wait(view, 3, LOCKED)
      }
      // Critical section
      const val = view[2]
      view[2] = val + 1
      // Release
      Atomics.store(view, 3, UNLOCKED)
      Atomics.notify(view, 3, 1)
    }
  }

  parentPort!.postMessage('done')
}
