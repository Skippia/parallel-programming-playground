/**
 * Async Semaphore — limits concurrency of async operations within the event loop.
 *
 * This is the async analog of a counting semaphore. Instead of blocking threads
 * with Atomics.wait(), it queues Promise resolve callbacks.
 *
 * Equivalent to what `p-limit` does under the hood.
 */

export class AsyncSemaphore {
  private current = 0
  private queue: Array<() => void> = []

  constructor(private readonly maxConcurrency: number) {
    if (maxConcurrency < 1) throw new Error('maxConcurrency must be >= 1')
  }

  async acquire(): Promise<void> {
    if (this.current < this.maxConcurrency) {
      this.current++
      return
    }

    return new Promise<void>((resolve) => {
      this.queue.push(resolve)
    })
  }

  release(): void {
    const next = this.queue.shift()
    if (next) {
      // ? Hand the slot directly to the next waiter (current stays the same)
      next()
    } else {
      if (this.current <= 0) throw new Error('release() called without matching acquire()')
      this.current--
    }
  }

  get available(): number {
    return this.maxConcurrency - this.current
  }

  get waiting(): number {
    return this.queue.length
  }
}
