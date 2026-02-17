/**
 * Async Mutex — single-threaded (event loop) mutual exclusion primitive.
 *
 * Unlike Atomics-based Mutex that works across worker_threads via SharedArrayBuffer,
 * AsyncMutex coordinates concurrent async operations within ONE thread (event loop).
 *
 * Use case: protecting a shared resource (DB connection, file, in-memory state)
 * from concurrent async access (e.g. two overlapping HTTP handlers).
 *
 * Implementation: FIFO queue of Promise resolve callbacks.
 */

export class AsyncMutex {
  private locked = false
  private queue: Array<() => void> = []

  async acquire(): Promise<void> {
    if (!this.locked) {
      this.locked = true
      return
    }

    // ? Wait in line — the promise resolves when it's our turn
    return new Promise<void>((resolve) => {
      this.queue.push(resolve)
    })
  }

  release(): void {
    if (!this.locked) {
      throw new Error('Cannot release: mutex is not locked')
    }

    const next = this.queue.shift()
    if (next) {
      // ? Hand lock directly to the next waiter (stays locked)
      next()
    } else {
      this.locked = false
    }
  }

  /**
   * Convenience wrapper: acquires, runs fn, releases even on error.
   */
  async runExclusive<T>(fn: () => Promise<T>): Promise<T> {
    await this.acquire()
    try {
      return await fn()
    } finally {
      this.release()
    }
  }
}

// ── Demo ────────────────────────────────────────────────────────────────────

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function main() {
  const mutex = new AsyncMutex()
  let balance = 100

  async function withdraw(name: string, amount: number) {
    await mutex.acquire()
    try {
      console.log(`[${name}] checking balance: ${balance}`)
      await sleep(50) // simulate async DB read
      if (balance >= amount) {
        await sleep(50) // simulate async DB write
        balance -= amount
        console.log(`[${name}] withdrew ${amount}, new balance: ${balance}`)
      } else {
        console.log(`[${name}] insufficient funds`)
      }
    } finally {
      mutex.release()
    }
  }

  console.log('=== Without mutex (race condition) ===')
  let unsafeBalance = 100
  async function unsafeWithdraw(name: string, amount: number) {
    console.log(`[${name}] checking balance: ${unsafeBalance}`)
    await sleep(50)
    if (unsafeBalance >= amount) {
      await sleep(50)
      unsafeBalance -= amount
      console.log(`[${name}] withdrew ${amount}, new balance: ${unsafeBalance}`)
    } else {
      console.log(`[${name}] insufficient funds`)
    }
  }

  // Both see balance=100, both withdraw 80 => balance goes negative!
  await Promise.all([unsafeWithdraw('Alice', 80), unsafeWithdraw('Bob', 80)])
  console.log(`Final unsafe balance: ${unsafeBalance} (expected: should not go below 0)\n`)

  console.log('=== With mutex (safe) ===')
  await Promise.all([withdraw('Alice', 80), withdraw('Bob', 80)])
  console.log(`Final safe balance: ${balance}`)
}

main()
