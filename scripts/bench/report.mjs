import fs from 'node:fs'
import path from 'node:path'

import { formatBytes, formatMs, formatPercent, median } from './util.mjs'

export function evaluateRun(run, config) {
  const checks = []
  const add = (id, ok, actual, expected, level = 'fail') => {
    checks.push({ id, ok, actual, expected, level })
  }
  const measure = run.measure
  const db = run.db
  add('db-zero', db.initial.requests === 0 && db.initial.responses === 0, db.initial, '0/0')
  add('app-alive', !run.app.exitedDuringRun, run.app.exitedDuringRun ? 'exited' : 'alive', 'alive')
  add('rps', measure.successRps >= config.targetRps, measure.successRps, `>=${config.targetRps}`)
  add('error-rate', measure.errorRate <= 0.001, measure.errorRate, '<=0.001')
  add('capture-rate', db.captureRate >= 0.999, db.captureRate, '>=0.999')
  add('drain', db.caughtUp && db.responsesDelta >= db.requestsDelta &&
    db.final.responses === db.final.requests,
    { caughtUp: db.caughtUp, requestsDelta: db.requestsDelta, responsesDelta: db.responsesDelta },
    'responses catch up')
  add('origin-hits', run.origin.hitsDelta >= measure.success, run.origin.hitsDelta, `>=${measure.success}`)
  add('logs', run.logs.matches.length === 0, run.logs.matches.map((item) => item.id), 'no errors')

  if (config.baseline) {
    const threshold = config.targetRps * config.baselineFactor
    add('baseline', run.baseline.rps >= threshold, run.baseline.rps, `>=${threshold}`, 'inconclusive')
  }

  const hasFail = checks.some((check) => check.level === 'fail' && !check.ok)
  const hasInconclusive = checks.some((check) => check.level === 'inconclusive' && !check.ok)
  let status = 'PASS'
  let exitCode = 0
  if (hasFail) {
    status = 'FAIL'
    exitCode = 1
  } else if (hasInconclusive) {
    status = 'INCONCLUSIVE'
    exitCode = 4
  }
  return { status, exitCode, checks }
}

export function summarizeRuns(runs, config) {
  const medians = {
    successRps: median(runs.map((run) => run.measure.successRps)),
    errorRate: median(runs.map((run) => run.measure.errorRate)),
    captureRate: median(runs.map((run) => run.db.captureRate)),
    p50: median(runs.map((run) => run.measure.latencyMs.p50)),
    p95: median(runs.map((run) => run.measure.latencyMs.p95)),
    p99: median(runs.map((run) => run.measure.latencyMs.p99))
  }
  let status = 'PASS'
  let exitCode = 0
  if (runs.some((run) => run.evaluation.status === 'FAIL')) {
    status = 'FAIL'
    exitCode = 1
  } else if (runs.some((run) => run.evaluation.status === 'INCONCLUSIVE')) {
    status = 'INCONCLUSIVE'
    exitCode = 4
  }
  return {
    status,
    exitCode,
    config,
    medians,
    runs: runs.map((run) => ({
      index: run.runIndex,
      status: run.evaluation.status,
      successRps: run.measure.successRps,
      errorRate: run.measure.errorRate,
      captureRate: run.db.captureRate,
      latencyMs: run.measure.latencyMs,
      result: run.resultPath
    }))
  }
}

export function printRunSummary(run) {
  const measure = run.measure
  const db = run.db
  console.log(`\nrun ${run.runIndex} ${run.evaluation.status}`)
  console.log(`  binary sha256=${run.app.sha256.slice(0, 16)}... ready=${run.app.readyMs.toFixed(0)}ms`)
  if (run.baseline.enabled) {
    console.log(`  baseline ${run.baseline.rps.toFixed(1)} rps (threshold ${run.baseline.threshold})`)
  }
  console.log(`  measure ${measure.successRps.toFixed(1)} rps success=${measure.success}/${measure.attempted} ` +
    `error=${formatPercent(measure.errorRate)} p50=${formatMs(measure.latencyMs.p50)} ` +
    `p95=${formatMs(measure.latencyMs.p95)} p99=${formatMs(measure.latencyMs.p99)}`)
  console.log(`  db requests +${db.requestsDelta} capture=${formatPercent(db.captureRate)} ` +
    `responses +${db.responsesDelta} drain=${db.caughtUp ? `${db.drainMs}ms` : 'TIMEOUT'} ` +
    `db=${formatBytes(db.sizes.db)} wal=${formatBytes(db.sizes.wal)}`)
  console.log(`  app cpu=${run.process.cpuAvgPercent.toFixed(1)}% rss=${formatBytes(run.process.rssPeakBytes)} ` +
    `sockets=${measure.clientSocketsCreated}`)
  console.log(`  logs=${run.logs.matches.length} result=${run.resultPath}`)
}

export function printSummary(summary, summaryPath) {
  console.log(`\noverall ${summary.status}`)
  console.log(`  median rps=${summary.medians.successRps.toFixed(1)} ` +
    `error=${formatPercent(summary.medians.errorRate)} capture=${formatPercent(summary.medians.captureRate)} ` +
    `p50=${formatMs(summary.medians.p50)} p95=${formatMs(summary.medians.p95)} p99=${formatMs(summary.medians.p99)}`)
  console.log(`  summary=${summaryPath}`)
}

export function writeJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`)
}
