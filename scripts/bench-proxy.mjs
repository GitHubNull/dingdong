import fs from 'node:fs'
import path from 'node:path'

import { helpText, parseArgs, validateConfig } from './bench/args.mjs'
import { assertDisplay, assertSqlite, appMetadata } from './bench/workspace.mjs'
import { cleanupActiveRun, executeRun } from './bench/run.mjs'
import { printRunSummary, printSummary, summarizeRuns, writeJson } from './bench/report.mjs'
import { BenchError, timestamp } from './bench/util.mjs'

async function main() {
  let config
  try {
    config = parseArgs(process.argv.slice(2))
    if (config.help) {
      console.log(helpText())
      return 0
    }
    validateConfig(config)
    assertDisplay(config.display)
    assertSqlite()
  } catch (error) {
    if (error instanceof BenchError) {
      console.error(error.message)
      return error.exitCode
    }
    console.error(error.stack || error.message)
    return 1
  }

  const sessionDir = path.join(config.outDir, `bench-${timestamp()}`)
  fs.mkdirSync(sessionDir, { recursive: true })
  const binary = appMetadata(config.app)
  console.log(`Dingdong proxy benchmark`)
  console.log(`  app=${config.app}`)
  console.log(`  sha256=${binary.sha256}`)
  console.log(`  workload=http keep-alive concurrency=${config.concurrency} ` +
    `response=${config.responseBytes}B warmup=${config.warmup}s measure=${config.duration}s`)
  console.log(`  target=${config.targetRps} rps session=${sessionDir}`)

  let interrupted = false
  const onSignal = async (signal) => {
    if (interrupted) return
    interrupted = true
    console.error(`\n收到 ${signal}，正在清理被测进程…`)
    try {
      await cleanupActiveRun()
    } finally {
      process.exit(signal === 'SIGINT' ? 130 : 143)
    }
  }
  process.once('SIGINT', () => { void onSignal('SIGINT') })
  process.once('SIGTERM', () => { void onSignal('SIGTERM') })

  const runs = []
  try {
    for (let index = 0; index < config.runs; index += 1) {
      const run = await executeRun({ config, sessionDir, runIndex: index })
      runs.push(run)
      printRunSummary(run)
    }
  } catch (error) {
    const exitCode = error instanceof BenchError ? error.exitCode : 1
    const failurePath = path.join(sessionDir, 'error.json')
    writeJson(failurePath, {
      status: 'ERROR',
      exitCode,
      message: error.message,
      stack: error.stack,
      at: new Date().toISOString(),
      config
    })
    console.error(`\nbenchmark failed: ${error.message}`)
    console.error(`  error=${failurePath}`)
    return exitCode
  }

  const summary = summarizeRuns(runs, config)
  const summaryPath = path.join(sessionDir, 'summary.json')
  writeJson(summaryPath, summary)
  printSummary(summary, summaryPath)
  return summary.exitCode
}

main().then((exitCode) => {
  process.exitCode = exitCode
})
