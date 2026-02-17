/**
 * Bounded Channel — async producer-consumer queue with backpressure.
 *
 * Inspired by Go channels and Rust's `tokio::sync::mpsc`.
 *
 * - `send(value)` blocks (awaits) when the channel is full
 * - `receive()` blocks (awaits) when the channel is empty
 * - Bounded capacity provides natural backpressure:
 *   fast producer slows down when consumer can't keep up
 *
 * This is the fundamental building block for:
 * - Producer-consumer patterns
 * - Pipeline stages
 * - Work distribution with backpressure
 */

export class BoundedChannel<T> {
  private buffer: T[] = []
  private sendQueue: Array<{ value: T; resolve: () => void; reject: (err: Error) => void }> = []
  private receiveQueue: Array<{ resolve: (value: T) => void; reject: (err: Error) => void }> = []
  private closed = false

  constructor(private readonly capacity: number) {
    if (capacity < 1) throw new Error('capacity must be >= 1')
  }

  async send(value: T): Promise<void> {
    if (this.closed) throw new Error('Channel is closed')

    // ? If a receiver is already waiting, hand the value directly
    if (this.receiveQueue.length > 0) {
      const receiver = this.receiveQueue.shift()!
      receiver.resolve(value)
      return
    }

    // ? If buffer has room, just push
    if (this.buffer.length < this.capacity) {
      this.buffer.push(value)
      return
    }

    // ? Buffer is full — block the sender until space opens up
    return new Promise<void>((resolve, reject) => {
      this.sendQueue.push({ value, resolve, reject })
    })
  }

  async receive(): Promise<T> {
    // ? If buffer has items, return one and maybe unblock a sender
    if (this.buffer.length > 0) {
      const value = this.buffer.shift()!

      // Unblock a waiting sender if any
      if (this.sendQueue.length > 0) {
        const sender = this.sendQueue.shift()!
        this.buffer.push(sender.value)
        sender.resolve()
      }

      return value
    }

    // ? If a sender is waiting (buffer was 0-capacity edge case or just drained), take directly
    if (this.sendQueue.length > 0) {
      const sender = this.sendQueue.shift()!
      sender.resolve()
      return sender.value
    }

    if (this.closed) throw new Error('Channel is closed and empty')

    // ? Nothing available — block the receiver
    return new Promise<T>((resolve, reject) => {
      this.receiveQueue.push({ resolve, reject })
    })
  }

  close(): void {
    this.closed = true

    const error = new Error('Channel is closed')
    for (const sender of this.sendQueue) sender.reject(error)
    this.sendQueue.length = 0

    for (const receiver of this.receiveQueue) receiver.reject(error)
    this.receiveQueue.length = 0
  }

  get size(): number {
    return this.buffer.length
  }

  get isClosed(): boolean {
    return this.closed
  }
}
