/**
 * Barrier — synchronization point where N participants must all arrive
 * before any of them can proceed.
 *
 * Use case: phased computation — all workers must finish phase 1
 * before any can start phase 2.
 *
 * This implementation works within a single event loop (async barrier).
 * For cross-thread barriers, see demo-worker-barrier.ts which uses SharedArrayBuffer.
 */

export class Barrier {
  private count = 0
  private waiters: Array<() => void> = []
  private generation = 0

  constructor(private readonly parties: number) {
    if (parties < 1) throw new Error('parties must be >= 1')
  }

  async wait(): Promise<void> {
    this.count++

    if (this.count === this.parties) {
      // ? Last one to arrive — release everyone
      this.count = 0
      this.generation++
      const toRelease = this.waiters.splice(0)
      for (const resolve of toRelease) {
        resolve()
      }
      return
    }

    // ? Not everyone is here yet — wait
    return new Promise<void>((resolve) => {
      this.waiters.push(resolve)
    })
  }

  get arrived(): number {
    return this.count
  }

  get currentGeneration(): number {
    return this.generation
  }
}
