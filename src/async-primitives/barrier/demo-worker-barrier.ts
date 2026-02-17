/**
 * Demo: Barrier with worker_threads — phased synchronization.
 *
 * Main thread spawns N workers. Each worker does phase 1, hits barrier,
 * then does phase 2. All workers must complete phase 1 before any starts phase 2.
 *
 * Uses SharedArrayBuffer + Atomics for cross-thread barrier.
 */

import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const __filename_ = fileURLToPath(import.meta.url)
const WORKER_COUNT = 4
const BOOTSTRAP = path.resolve(__filename_, '../../../shared/worker-bootstrap.cjs')

if (isMainThread) {
  // ── Main thread ───────────────────────────────────────────────────
  // SharedArrayBuffer layout:
  //   [0] = barrier counter (how many have arrived)
  //   [1] = barrier generation (to handle reuse)
  const shared = new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT * 2)
  const view = new Int32Array(shared)
  Atomics.store(view, 0, 0) // counter
  Atomics.store(view, 1, 0) // generation

  console.log(`=== Worker Barrier Demo (${WORKER_COUNT} workers) ===\n`)

  let completed = 0
  for (let i = 0; i < WORKER_COUNT; i++) {
    const worker = new Worker(BOOTSTRAP, {
      workerData: { workerPath: __filename_, id: i, shared, total: WORKER_COUNT },
    })

    worker.on('message', (msg: string) => console.log(msg))
    worker.on('exit', () => {
      completed++
      if (completed === WORKER_COUNT) {
        console.log('\nAll workers finished both phases!')
      }
    })
  }
} else {
  // ── Worker thread ─────────────────────────────────────────────────
  const { id, shared, total } = workerData as {
    id: number
    shared: SharedArrayBuffer
    total: number
  }
  const view = new Int32Array(shared)

  function barrierWait() {
    const gen = Atomics.load(view, 1)

    const arrived = Atomics.add(view, 0, 1) + 1

    if (arrived === total) {
      // ? Last to arrive: reset counter, bump generation, wake everyone
      Atomics.store(view, 0, 0)
      Atomics.add(view, 1, 1)
      Atomics.notify(view, 1, total - 1) // wake all others
    } else {
      // ? Wait until generation changes
      Atomics.wait(view, 1, gen)
    }
  }

  // Phase 1
  const phase1Time = 50 + Math.floor(Math.random() * 100)
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, phase1Time) // sleep
  parentPort!.postMessage(`  Worker-${id}: Phase 1 done (${phase1Time}ms)`)

  // Barrier — everyone must finish phase 1 before phase 2 starts
  barrierWait()
  parentPort!.postMessage(`  Worker-${id}: --- BARRIER PASSED ---`)

  // Phase 2
  const phase2Time = 50 + Math.floor(Math.random() * 100)
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, phase2Time)
  parentPort!.postMessage(`  Worker-${id}: Phase 2 done (${phase2Time}ms)`)
}
