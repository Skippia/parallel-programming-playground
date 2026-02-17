/**
 * Bootstrap script for worker_threads that registers tsx loader.
 *
 * Usage:
 *   new Worker(path.join(__dirname, '../shared/worker-bootstrap.cjs'), {
 *     workerData: { workerPath: __filename, ...yourData },
 *   })
 *
 * The worker will:
 *   1. Register tsx CJS loader
 *   2. Require the actual TypeScript worker file specified in workerData.workerPath
 */
const path = require('path')
const { workerData } = require('worker_threads')

// Register tsx so we can require .ts files
require(path.join(__dirname, '../../node_modules/tsx/dist/preflight.cjs'))

// Load the actual worker file
require(workerData.workerPath)
