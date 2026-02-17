# parallel-programming-playground

Parallel programming in Node.js: mutex, semaphore, atomics, worker threads, worker pools.

## Structure

- `src/sync-primitives/` — Mutex (4 implementations + deadlock/livelock/race demos), Semaphore (binary naive, binary atomics, counting)
- `src/atomic-benchmarks/` — Atomics benchmarks: shared counter, sharding, per-thread slots, workerpool
- `src/worker-thread/` — Basic worker_threads examples (single file, image resize, express+bcrypt)
- `src/worker-pool/` — Custom WorkerPool implementation, bcrypt experiments, video resize, npm workerpool comparison

## Setup

```bash
npm install
```

## Usage

Run any example with tsx:

```bash
npx tsx src/sync-primitives/mutex/1-mutex-base.ts
```
