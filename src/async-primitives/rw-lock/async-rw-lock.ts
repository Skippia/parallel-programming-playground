/**
 * Async Read-Write Lock
 *
 * Allows either:
 * - Multiple concurrent readers  (shared access)
 * - Exactly one writer           (exclusive access)
 *
 * Write-preferring: when a writer is waiting, new readers queue behind it.
 * This prevents writer starvation in read-heavy workloads.
 *
 * Use case: in-memory cache with frequent reads and rare updates.
 */

export class AsyncRWLock {
  private readers = 0
  private writer = false
  private writerWaiting = false
  private readQueue: Array<() => void> = []
  private writeQueue: Array<() => void> = []

  async acquireRead(): Promise<void> {
    // ? Allow read if no writer active AND no writer waiting (write-preferring)
    if (!this.writer && !this.writerWaiting) {
      this.readers++
      return
    }

    return new Promise<void>((resolve) => {
      this.readQueue.push(resolve)
    })
  }

  releaseRead(): void {
    if (this.readers <= 0) throw new Error('No active readers to release')
    this.readers--

    // ? If last reader leaves and a writer is waiting, wake the writer
    if (this.readers === 0 && this.writeQueue.length > 0) {
      this.writer = true
      this.writerWaiting = this.writeQueue.length > 1
      const next = this.writeQueue.shift()!
      next()
    }
  }

  async acquireWrite(): Promise<void> {
    if (!this.writer && this.readers === 0) {
      this.writer = true
      return
    }

    this.writerWaiting = true
    return new Promise<void>((resolve) => {
      this.writeQueue.push(resolve)
    })
  }

  releaseWrite(): void {
    if (!this.writer) throw new Error('No active writer to release')
    this.writer = false

    // ? Prefer waking next writer if any
    if (this.writeQueue.length > 0) {
      this.writer = true
      this.writerWaiting = this.writeQueue.length > 1
      const next = this.writeQueue.shift()!
      next()
      return
    }

    this.writerWaiting = false

    // ? Otherwise wake ALL waiting readers
    while (this.readQueue.length > 0) {
      this.readers++
      const reader = this.readQueue.shift()!
      reader()
    }
  }

  get state(): string {
    if (this.writer) return 'write-locked'
    if (this.readers > 0) return `read-locked (${this.readers} readers)`
    return 'unlocked'
  }
}

// ── Demo: concurrent cache reads + exclusive writes ─────────────────────

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function main() {
  const lock = new AsyncRWLock()
  const cache = new Map<string, number>()
  cache.set('counter', 0)

  const start = Date.now()
  const elapsed = () => `${(Date.now() - start).toString().padStart(5)}ms`

  async function reader(id: number) {
    await lock.acquireRead()
    try {
      console.log(`[${elapsed()}] Reader-${id}: reading counter = ${cache.get('counter')} [${lock.state}]`)
      await sleep(100) // simulate read work
    } finally {
      lock.releaseRead()
      console.log(`[${elapsed()}] Reader-${id}: done`)
    }
  }

  async function writer(id: number, value: number) {
    await lock.acquireWrite()
    try {
      console.log(`[${elapsed()}] Writer-${id}: writing counter = ${value} [${lock.state}]`)
      await sleep(150) // simulate write work
      cache.set('counter', value)
    } finally {
      lock.releaseWrite()
      console.log(`[${elapsed()}] Writer-${id}: done`)
    }
  }

  console.log('=== ReadWriteLock Demo ===')
  console.log('Multiple readers can run concurrently, but writers are exclusive\n')

  await Promise.all([
    reader(1),          // concurrent with reader(2)
    reader(2),          // concurrent with reader(1)
    writer(1, 42),      // waits for readers to finish, blocks new readers
    reader(3),          // queued behind writer (write-preferring)
    reader(4),          // queued behind writer
    writer(2, 100),     // queued behind reader(3) and reader(4)
  ])

  console.log(`\nFinal counter: ${cache.get('counter')}`)
}

main()
