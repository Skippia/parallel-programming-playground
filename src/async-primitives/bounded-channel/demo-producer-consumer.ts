/**
 * Demo: Fast producer + Slow consumer with backpressure via BoundedChannel.
 *
 * Producer generates items every 50ms, consumer processes every 200ms.
 * Channel capacity = 3, so producer gets throttled by backpressure.
 */

import { BoundedChannel } from './bounded-channel.js'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function main() {
  const channel = new BoundedChannel<number>(3)
  const start = Date.now()
  const elapsed = () => `${(Date.now() - start).toString().padStart(5)}ms`

  const ITEMS = 8

  // ? Fast producer — wants to push every 50ms
  const producer = async () => {
    for (let i = 1; i <= ITEMS; i++) {
      console.log(`[${elapsed()}] Producer: sending item ${i} (channel size: ${channel.size})`)
      await channel.send(i)
      console.log(`[${elapsed()}] Producer: item ${i} accepted`)
      await sleep(50)
    }
    console.log(`[${elapsed()}] Producer: done`)
  }

  // ? Slow consumer — processes every 200ms
  const consumer = async () => {
    for (let i = 0; i < ITEMS; i++) {
      const value = await channel.receive()
      console.log(`[${elapsed()}] Consumer: processing item ${value}...`)
      await sleep(200) // simulate slow processing
      console.log(`[${elapsed()}] Consumer: finished item ${value}`)
    }
    console.log(`[${elapsed()}] Consumer: done`)
  }

  console.log('=== Bounded Channel: Fast Producer + Slow Consumer ===')
  console.log(`Channel capacity: 3, Producer interval: 50ms, Consumer interval: 200ms\n`)

  await Promise.all([producer(), consumer()])

  console.log('\n? Notice how the producer slows down once the channel is full (backpressure)')
}

main()
