import { median } from '../util.mjs'
import { buildThresholdsFromMedians, DEFAULT_THRESHOLDS } from './profile.mjs'

export function evaluateProfileRun(profileResult, thresholds) {
  const checks = []
  const add = (id, ok, actual, expected, level = 'fail') => {
    checks.push({ id, ok, actual, expected, level })
  }
  const measure = profileResult.measure
  const db = profileResult.db
  const limits = thresholds?.profiles?.[profileResult.profile]

  add('db-zero', db.initial.requests === 0 && db.initial.responses === 0, db.initial, '0/0')
  add('app-alive', !profileResult.app.exitedDuringRun, 'alive', 'alive')
  add('error-rate', measure.errorRate <= (thresholds?.errorRateMax ?? DEFAULT_THRESHOLDS.errorRateMax),
    measure.errorRate, `<=${thresholds?.errorRateMax ?? DEFAULT_THRESHOLDS.errorRateMax}`)
  add('capture-rate', db.captureRate >= (thresholds?.captureRateMin ?? DEFAULT_THRESHOLDS.captureRateMin),
    db.captureRate, `>=${thresholds?.captureRateMin ?? DEFAULT_THRESHOLDS.captureRateMin}`)
  add('drain', db.caughtUp && db.responsesDelta >= db.requestsDelta,
    { caughtUp: db.caughtUp, requestsDelta: db.requestsDelta, responsesDelta: db.responsesDelta },
    'responses catch up')
  add('logs', profileResult.logs.matches.length === 0,
    profileResult.logs.matches.map((item) => item.id), 'no errors')

  if (limits) {
    add('rps', measure.successRps >= limits.minRps, measure.successRps, `>=${limits.minRps}`)
    add('p99', measure.latencyMs.p99 <= limits.p99MaxMs, measure.latencyMs.p99, `<=${limits.p99MaxMs}ms`)
  }

  const hasFail = checks.some((check) => check.level === 'fail' && !check.ok)
  return { status: hasFail ? 'FAIL' : 'PASS', exitCode: hasFail ? 1 : 0, checks }
}

export function summarizeShopRuns(runs, config, thresholds) {
  const profileIds = Object.keys(runs[0]?.profiles ?? {})
  const medians = {}
  for (const id of profileIds) {
    medians[id] = {
      successRps: median(runs.map((run) => run.profiles[id].measure.successRps)),
      errorRate: median(runs.map((run) => run.profiles[id].measure.errorRate)),
      captureRate: median(runs.map((run) => run.profiles[id].db.captureRate)),
      p50: median(runs.map((run) => run.profiles[id].measure.latencyMs.p50)),
      p95: median(runs.map((run) => run.profiles[id].measure.latencyMs.p95)),
      p99: median(runs.map((run) => run.profiles[id].measure.latencyMs.p99)),
      drainMs: median(runs.map((run) => run.profiles[id].db.drainMs)),
      cpuAvgPercent: median(runs.map((run) => run.profiles[id].process.cpuAvgPercent)),
      rssPeakBytes: median(runs.map((run) => run.profiles[id].process.rssPeakBytes))
    }
  }
  const tlsOverhead = medians.https && medians.http && medians.http.p99 > 0
    ? Math.round((medians.https.p99 / medians.http.p99) * 100) / 100
    : null
  const tlsOverheadP50 = medians.https && medians.http && medians.http.p50 > 0
    ? Math.round((medians.https.p50 / medians.http.p50) * 100) / 100
    : null

  let status = 'PASS'
  let exitCode = 0
  for (const run of runs) {
    for (const id of profileIds) {
      const evaluation = evaluateProfileRun(run.profiles[id], thresholds)
      run.profiles[id].evaluation = evaluation
      if (evaluation.status === 'FAIL') {
        status = 'FAIL'
        exitCode = 1
      }
    }
  }

  const tlsCheck = thresholds?.tlsOverheadFactor != null && tlsOverhead != null
    ? { ok: tlsOverhead <= thresholds.tlsOverheadFactor, actual: tlsOverhead, expected: `<=${thresholds.tlsOverheadFactor}` }
    : null
  if (tlsCheck && !tlsCheck.ok && status === 'PASS') {
    status = 'FAIL'
    exitCode = 1
  }

  return {
    status,
    exitCode,
    config,
    recordedAt: new Date().toISOString(),
    thresholds,
    medians,
    tlsOverhead,
    tlsOverheadP50,
    tlsCheck,
    runs: runs.map((run) => ({
      index: run.runIndex,
      startedAt: run.startedAt,
      profiles: Object.fromEntries(Object.entries(run.profiles).map(([id, profile]) => [id, {
        status: profile.evaluation?.status ?? 'PASS',
        successRps: profile.measure.successRps,
        errorRate: profile.measure.errorRate,
        captureRate: profile.db.captureRate,
        latencyMs: profile.measure.latencyMs,
        result: profile.resultPath
      }]))
    }))
  }
}

export function thresholdsFromSummary(summary) {
  return buildThresholdsFromMedians(summary.medians)
}

export function renderReportDataMd(summary) {
  const lines = []
  lines.push('# bench-shop 实测数据（自动生成，请勿手改）')
  lines.push('')
  lines.push(`- 判定：${summary.status}`)
  lines.push(`- 记录时间：${summary.recordedAt}`)
  lines.push(`- 并发：${summary.config.concurrency}，预热 ${summary.config.warmup}s，测量 ${summary.config.duration}s，runs ${summary.config.runs ?? '?'}`)
  if (summary.tlsOverhead != null) {
    lines.push(`- TLS 开销比（https.p99 / http.p99）：${summary.tlsOverhead}；p50 比：${summary.tlsOverheadP50}`)
  }
  lines.push('')
  lines.push('## 分 profile 中位数')
  lines.push('')
  lines.push('| profile | RPS | p50 ms | p95 ms | p99 ms | 错误率 | 落库率 | drain ms | CPU 均值 % | RSS 峰值 |')
  lines.push('|---|---|---|---|---|---|---|---|---|---|')
  for (const [id, m] of Object.entries(summary.medians)) {
    lines.push(`| ${id} | ${m.successRps.toFixed(1)} | ${m.p50.toFixed(2)} | ${m.p95.toFixed(2)} | ${m.p99.toFixed(2)} ` +
      `| ${(m.errorRate * 100).toFixed(3)}% | ${(m.captureRate * 100).toFixed(2)}% | ${m.drainMs.toFixed(0)} ` +
      `| ${m.cpuAvgPercent.toFixed(1)} | ${(m.rssPeakBytes / 1048576).toFixed(1)} MB |`)
  }
  lines.push('')
  return `${lines.join('\n')}\n`
}
