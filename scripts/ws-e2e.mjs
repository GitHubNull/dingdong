import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { assertDisplay, prepareWorkspace } from './bench/workspace.mjs'
import { cleanupWorkspace, readTail, scanLog, startApp, stopApp, waitForReady } from './bench/app.mjs'
import { ensureBuilt, findFreePort, startTarget } from './bench/shop/target.mjs'
import { SHOP_CA_PATH } from './bench/shop/profile.mjs'
import { BenchError, sleep, timestamp } from './bench/util.mjs'
import { REPO_ROOT, createBridge, removeStaleToken, resetTargetStats, targetStats, waitForBridgeToken } from './ws-e2e/bridge.mjs'
import { check } from './ws-e2e/helpers.mjs'
import { ensureProbe } from './ws-e2e/probe.mjs'
import { runInteractScenarios } from './ws-e2e/interact.mjs'
import { runProtocolScenarios } from './ws-e2e/protocol.mjs'

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url))
const APP_BINARY = path.join(REPO_ROOT, 'frontend/src-tauri/target/debug/dingdong')
const DEFAULT_OUT_DIR = path.join(REPO_ROOT, '.tmp/ws-e2e')

function parseArgs(argv) {
  const options = {
    keepWorkdir: false,
    skipTimeout: false,
    outDir: DEFAULT_OUT_DIR,
    display: process.env.DISPLAY || '',
    help: false
  }
  for (let index = 0; index < argv.length; index += 1) {
    const raw = argv[index]
    const [flag, inline] = raw.includes('=') ? raw.split(/=(.*)/s, 2) : [raw, undefined]
    if (flag === '--keep-workdir') { options.keepWorkdir = true; continue }
    if (flag === '--skip-timeout') { options.skipTimeout = true; continue }
    if (flag === '--help') { options.help = true; continue }
    if (flag === '--out-dir' || flag === '--display') {
      const value = inline ?? argv[++index]
      if (!value) throw new BenchError(`${flag} 需要一个值`, 2)
      if (flag === '--out-dir') options.outDir = path.resolve(value)
      else options.display = value
      continue
    }
    throw new BenchError(`未知参数：${raw}`, 2)
  }
  return options
}

function helpText() {
  return `Dingdong WebSocket 端到端验收（真实靶站 + 真实叮咚 + 调试桥）

用法：
  node scripts/ws-e2e.mjs [options]

前置：
  make ws-e2e-build   # 构建 debug 叮咚、release 靶站与 ws-probe
  桌面会话（DISPLAY），用于启动叮咚窗口

参数：
  --skip-timeout     跳过 30s 自动放行场景（约省 31s）
  --keep-workdir     保留临时数据目录与日志
  --out-dir <path>   结果目录（默认 .tmp/ws-e2e）
  --display <name>   X11 DISPLAY
  --help             显示帮助

退出码：0 通过，1 断言失败，2 参数错误，3 环境/启动失败。`
}

async function waitForFile(filePath, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (fs.existsSync(filePath)) return
    await sleep(100)
  }
  throw new BenchError(`等待 ${label} 超时：${filePath}`, 3)
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  if (options.help) {
    console.log(helpText())
    return 0
  }
  assertDisplay(options.display)
  ensureBuilt()
  ensureProbe()
  if (!fs.existsSync(APP_BINARY)) {
    throw new BenchError(`找不到 debug 叮咚二进制：${APP_BINARY}\n请先执行：make ws-e2e-build`, 3)
  }

  const sessionDir = path.join(options.outDir, `ws-e2e-${timestamp()}`)
  const runDir = path.join(sessionDir, 'run')
  fs.mkdirSync(runDir, { recursive: true })
  const config = {
    app: APP_BINARY,
    display: options.display,
    proxyPort: await findFreePort(),
    startupTimeout: 30000,
    shutdownTimeout: 5000,
    timeout: 10000,
    webkitMode: 'software',
    keepWorkdir: options.keepWorkdir,
    skipTimeout: options.skipTimeout
  }

  let workspace = null
  let target = null
  let app = null
  let cleaned = false
  const startedAt = Date.now()

  async function cleanup() {
    if (cleaned) return
    cleaned = true
    try {
      if (app) await stopApp(app, config.shutdownTimeout)
    } catch (error) {
      console.error(`停止叮咚失败：${error.message}`)
    }
    try {
      if (target) await target.close()
    } catch (error) {
      console.error(`停止靶站失败：${error.message}`)
    }
    cleanupWorkspace(workspace?.workDir, options.keepWorkdir)
  }

  process.once('SIGINT', () => { void cleanup().finally(() => process.exit(130)) })
  process.once('SIGTERM', () => { void cleanup().finally(() => process.exit(143)) })

  try {
    console.log('Dingdong WebSocket E2E')
    console.log(`  app=${APP_BINARY}`)
    console.log(`  session=${sessionDir}`)
    workspace = await prepareWorkspace(config, runDir)
    const debugPort = await findFreePort()
    workspace.env.DINGDONG_AUTOSTART_INTERCEPT = '1'
    workspace.env.DINGDONG_UPSTREAM_CA = SHOP_CA_PATH
    workspace.env.DINGDONG_WEB_DEBUG = '1'
    workspace.env.DINGDONG_WEB_DEBUG_PORT = String(debugPort)
    workspace.env.DINGDONG_WEB_DEBUG_CONFIG = path.join(
      workspace.workDir,
      'dingdong-web-debug.json'
    )
    workspace.env.RUST_LOG = 'warn'

    const shopPort = await findFreePort()
    target = await startTarget({
      scheme: 'https',
      port: shopPort,
      workDir: workspace.workDir,
      startupTimeout: config.startupTimeout
    })
    removeStaleToken(workspace.env.DINGDONG_WEB_DEBUG_CONFIG)
    app = startApp(config, workspace)
    const readyMs = await waitForReady(app, workspace, config)
    const bootstrap = await waitForBridgeToken(
      workspace.env.DINGDONG_WEB_DEBUG_CONFIG,
      15000
    )
    await waitForFile(
      path.join(workspace.appDataDir, 'certs', 'ca.crt'),
      10000,
      '叮咚 MITM CA'
    )
    const bridge = createBridge(bootstrap)
    const ctx = {
      bridge,
      shopPort,
      proxyPort: workspace.proxyPort,
      shopCaPath: SHOP_CA_PATH,
      dingdongCaPath: path.join(workspace.appDataDir, 'certs', 'ca.crt'),
      skipTimeout: options.skipTimeout,
      checks: [],
      targetStats: () => targetStats(shopPort),
      resetTargetStats: () => resetTargetStats(shopPort)
    }

    console.log(`  proxy=127.0.0.1:${workspace.proxyPort}  shop=https://127.0.0.1:${shopPort}`)
    console.log(`  debug=127.0.0.1:${bootstrap.port}  ready=${readyMs}ms  workdir=${workspace.workDir}`)

    await runInteractScenarios(ctx)
    await runProtocolScenarios(ctx)

    const scan = scanLog(app.meta.logPath)
    const serious = scan.matches.filter((match) => match.id === 'panic' || match.id === 'persist')
    check(ctx, '应用日志无 panic / 落库失败', () => assert.equal(serious.length, 0))

    const passed = ctx.checks.filter((item) => item.ok).length
    const failed = ctx.checks.length - passed
    const seconds = ((Date.now() - startedAt) / 1000).toFixed(1)
    console.log(`\nWS E2E: ${passed} 项通过，${failed} 项失败，用时 ${seconds}s`)
    if (failed > 0) return 1
    return 0
  } catch (error) {
    console.error(`\nWS E2E 失败：${error.message}`)
    if (app?.meta?.logPath) console.error(`\n--- 叮咚日志尾部 ---\n${readTail(app.meta.logPath, 40)}`)
    if (target?.meta?.logPath) console.error(`\n--- 靶站日志尾部 ---\n${readTail(target.meta.logPath, 40)}`)
    if (!(error instanceof BenchError)) console.error(error.stack)
    return error instanceof BenchError ? error.exitCode : 1
  } finally {
    await cleanup()
    if (options.keepWorkdir) {
      console.log(`保留工作目录：${workspace?.workDir ?? sessionDir}`)
    }
  }
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    console.error(error.stack || error.message)
    process.exit(1)
  })
