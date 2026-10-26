import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import {
  cleanupWorkspace,
  scanLog,
  startApp,
  startProcSampler,
  stopApp,
  waitForReady
} from '../app.mjs'
import { createDbProbe } from '../db.mjs'
import { writeJson } from '../report.mjs'
import { BenchError, sleep } from '../util.mjs'
import { prepareWorkspace } from '../workspace.mjs'
import { createRng, warmCatalog } from './endpoints.mjs'
import { runMixedPhase } from './loadgen.mjs'
import { PROFILES, SHOP_CA_PATH } from './profile.mjs'
import { ensureBuilt, findFreePort, startTarget } from './target.mjs'

let cleanupHook = null

export function setCleanupHook(hook) {
  cleanupHook = hook
}

export async function cleanupActiveRun() {
  const hook = cleanupHook
  cleanupHook = null
  if (hook) await hook()
}

export async function executeShopRun({ config, sessionDir, runIndex }) {
  const runDir = path.join(sessionDir, `run-${runIndex + 1}`)
  fs.mkdirSync(runDir, { recursive: true })
  const startedAt = new Date().toISOString()
  ensureBuilt()
  const run = {
    runIndex: runIndex + 1,
    startedAt,
    environment: {
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      cpus: os.cpus().length,
      display: config.display
    },
    profiles: {}
  }

  try {
    for (const profile of PROFILES) {
      run.profiles[profile.id] = await executeProfileRun({ config, runDir, profile, runIndex })
    }
    run.resultPath = path.join(runDir, 'result.json')
    writeJson(run.resultPath, run)
  } finally {
    setCleanupHook(null)
  }
  run.endedAt = new Date().toISOString()
  return run
}

async function executeProfileRun({ config, runDir, profile, runIndex }) {
  let workspace = null
  let app = null
  let target = null
  let sampler = null
  let cleaned = false

  const cleanup = async () => {
    if (cleaned) return
    cleaned = true
    if (sampler) sampler.stop()
    await stopApp(app, config.shutdownTimeout)
    if (target) await target.close()
    cleanupWorkspace(workspace?.workDir, config.keepWorkdir)
  }
  setCleanupHook(cleanup)

  try {
    const profileDir = path.join(runDir, profile.id)
    fs.mkdirSync(profileDir, { recursive: true })
    workspace = await prepareWorkspace({ ...config, runDir: profileDir }, profileDir)
    if (profile.upstreamCa) {
      if (!fs.existsSync(SHOP_CA_PATH)) {
        throw new BenchError(`缺少上游 CA：${SHOP_CA_PATH}（请先启动一次 HTTPS 靶站生成证书）`, 3)
      }
      workspace.env.DINGDONG_UPSTREAM_CA = SHOP_CA_PATH
    }
    const targetPort = await findFreePort()
    target = await startTarget({
      scheme: profile.scheme,
      port: targetPort,
      workDir: workspace.workDir,
      startupTimeout: config.startupTimeout
    })
    const catalog = await warmCatalog({ scheme: profile.scheme, port: targetPort, timeoutMs: config.timeout })
    app = startApp(config, workspace)
    const readyMs = await waitForReady(app, workspace, config)
    const db = createDbProbe(workspace.dbPath)
    const initial = db.snapshot()
    if (initial.requests !== 0 || initial.responses !== 0) {
      throw new BenchError(`隔离失败：新数据目录已有 ${initial.requests} 请求`, 3)
    }
    sampler = startProcSampler(app.meta.pid)

    const rng = createRng((runIndex + 1) * 1000 + (profile.id === 'https' ? 7 : 0))
    const phase = (proxyPort, durationMs) => runMixedPhase({
      proxyPort,
      targetPort,
      scheme: profile.scheme,
      rng,
      concurrency: config.concurrency,
      durationMs,
      timeoutMs: config.timeout
    })

    const baseline = config.baseline
      ? { enabled: true, ...await phase(null, config.baselineDuration * 1000) }
      : { enabled: false }

    const warmup = await phase(workspace.proxyPort, config.warmup * 1000)
    if (config.warmup > 0) await db.waitForIdle(config.drainTimeout)

    const beforeMeasure = db.snapshot()
    const measure = await phase(workspace.proxyPort, config.duration * 1000)
    const drain = await db.waitForDrain(beforeMeasure, config.drainTimeout)
    await sleep(200)

    sampler.stop()
    const processSummary = sampler.summary()
    const exitedDuringRun = Boolean(app.meta.exit)
    const stop = await stopApp(app, config.shutdownTimeout)
    await target.close()
    target = null
    const final = db.snapshot()

    const result = {
      profile: profile.id,
      scheme: profile.scheme,
      app: { ...app.meta, readyMs, exitedDuringRun },
      ports: { proxy: workspace.proxyPort, target: targetPort },
      catalog,
      baseline,
      warmup,
      measure,
      db: {
        initial,
        beforeMeasure,
        final,
        requestsDelta: final.requests - beforeMeasure.requests,
        responsesDelta: final.responses - beforeMeasure.responses,
        captureRate: measure.attempted > 0 ? (final.requests - beforeMeasure.requests) / measure.attempted : 0,
        caughtUp: drain.caughtUp,
        drainMs: drain.elapsedMs,
        sizes: db.sizes(),
        quickCheck: db.quickCheck()
      },
      process: processSummary,
      stop,
      logs: scanLog(app.meta.logPath)
    }
    result.resultPath = path.join(profileDir, 'result.json')
    writeJson(result.resultPath, result)
    return result
  } finally {
    setCleanupHook(null)
    await cleanup()
  }
}
