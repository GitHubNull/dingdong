import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { cleanupWorkspace, scanLog, startApp, startProcSampler, stopApp, waitForReady } from './app.mjs'
import { prepareWorkspace } from './workspace.mjs'
import { createDbProbe } from './db.mjs'
import { startOrigin, runPhase } from './load.mjs'
import { evaluateRun, writeJson } from './report.mjs'
import { BenchError, sleep } from './util.mjs'

let cleanupHook = null

export function setCleanupHook(hook) {
  cleanupHook = hook
}

export async function cleanupActiveRun() {
  const hook = cleanupHook
  cleanupHook = null
  if (hook) await hook()
}

export async function executeRun({ config, sessionDir, runIndex }) {
  const runDir = path.join(sessionDir, `run-${runIndex + 1}`)
  fs.mkdirSync(runDir, { recursive: true })
  const startedAt = new Date().toISOString()
  let workspace = null
  let app = null
  let origin = null
  let sampler = null
  let cleaned = false

  const cleanup = async () => {
    if (cleaned) return
    cleaned = true
    if (sampler) sampler.stop()
    await stopApp(app, config.shutdownTimeout)
    if (origin) await origin.close()
    cleanupWorkspace(workspace?.workDir, config.keepWorkdir)
  }
  setCleanupHook(cleanup)

  try {
    workspace = await prepareWorkspace(config, runDir)
    origin = await startOrigin({ responseBytes: config.responseBytes })
    const originPort = origin.port
    app = startApp(config, workspace)
    const readyMs = await waitForReady(app, workspace, config)
    const db = createDbProbe(workspace.dbPath)
    const initial = db.snapshot()
    if (initial.requests !== 0 || initial.responses !== 0) {
      throw new BenchError(`隔离失败：新数据目录已有 ${initial.requests} 请求 / ${initial.responses} 响应`, 3)
    }
    sampler = startProcSampler(app.meta.pid)

    let baseline = { enabled: false, rps: 0, threshold: config.targetRps * config.baselineFactor }
    if (config.baseline) {
      const result = await runPhase({
        proxyPort: null,
        originPort,
        concurrency: config.concurrency,
        durationMs: config.baselineDuration * 1000,
        timeoutMs: config.timeout,
        responseBytes: config.responseBytes
      })
      baseline = {
        enabled: true,
        ...result,
        rps: result.successRps,
        threshold: config.targetRps * config.baselineFactor
      }
    }

    const warmup = await runPhase({
      proxyPort: workspace.proxyPort,
      originPort,
      concurrency: config.concurrency,
      durationMs: config.warmup * 1000,
      timeoutMs: config.timeout,
      responseBytes: config.responseBytes
    })
    if (config.warmup > 0) await db.waitForIdle(config.drainTimeout)

    const beforeMeasure = db.snapshot()
    const originHitsBefore = origin.hits()
    const measureCpuStart = process.cpuUsage()
    const measure = await runPhase({
      proxyPort: workspace.proxyPort,
      originPort,
      concurrency: config.concurrency,
      durationMs: config.duration * 1000,
      timeoutMs: config.timeout,
      responseBytes: config.responseBytes
    })
    const measureCpu = process.cpuUsage(measureCpuStart)
    const drain = await db.waitForDrain(beforeMeasure, config.drainTimeout)
    await sleep(200)

    const exitedDuringRun = Boolean(app.meta.exit)
    sampler.stop()
    const processSummary = sampler.summary()
    const stop = await stopApp(app, config.shutdownTimeout)
    const originHitsAfter = origin.hits()
    const originConnections = origin.connections()
    await origin.close()
    origin = null

    const final = db.snapshot()
    const requestsDelta = final.requests - beforeMeasure.requests
    const responsesDelta = final.responses - beforeMeasure.responses
    const captureRate = measure.success > 0 ? requestsDelta / measure.success : 0
    const logs = scanLog(app.meta.logPath)
    const clientCpuPercent = measure.wallMs > 0
      ? (((measureCpu.user + measureCpu.system) / 1_000_000) / (measure.wallMs / 1000)) * 100
      : 0

    const run = {
      runIndex: runIndex + 1,
      startedAt,
      endedAt: new Date().toISOString(),
      config,
      environment: {
        node: process.version,
        platform: process.platform,
        arch: process.arch,
        cpus: os.cpus().length,
        display: config.display,
        webkitMode: config.webkitMode
      },
      app: {
        ...app.meta,
        readyMs,
        exitedDuringRun
      },
      ports: { proxy: workspace.proxyPort, origin: originPort },
      baseline,
      warmup,
      measure,
      db: {
        initial,
        beforeMeasure,
        final,
        requestsDelta,
        responsesDelta,
        captureRate,
        caughtUp: drain.caughtUp,
        drainMs: drain.elapsedMs,
        sizes: db.sizes(),
        quickCheck: db.quickCheck()
      },
      origin: {
        hitsDelta: originHitsAfter - originHitsBefore,
        connections: originConnections
      },
      process: processSummary,
      client: {
        cpuPercent: round(clientCpuPercent),
        rssBytes: process.memoryUsage().rss
      },
      stop,
      logs
    }
    const evaluation = evaluateRun(run, config)
    run.evaluation = evaluation
    run.resultPath = path.join(runDir, 'result.json')
    writeJson(run.resultPath, run)
    return run
  } finally {
    setCleanupHook(null)
    await cleanup()
  }
}

function round(value) {
  return Math.round(value * 100) / 100
}
