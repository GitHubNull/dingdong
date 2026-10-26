import fs from 'node:fs'
import path from 'node:path'

import { appMetadata, assertDisplay, assertSqlite } from './bench/workspace.mjs'
import {
  renderReportDataMd,
  summarizeShopRuns,
  thresholdsFromSummary
} from './bench/shop/eval.mjs'
import {
  DEFAULT_THRESHOLDS,
  loadThresholds,
  PROFILES,
  saveThresholds,
  SHOP_DIR
} from './bench/shop/profile.mjs'
import { cleanupActiveRun, executeShopRun } from './bench/shop/run.mjs'
import { BenchError, timestamp } from './bench/util.mjs'
import { writeJson } from './bench/report.mjs'
import { workloadSummary } from './bench/shop/endpoints.mjs'

const DEFAULTS = {
  app: 'frontend/src-tauri/target/release/dingdong',
  concurrency: 64,
  duration: 15,
  warmup: 3,
  timeout: 10000,
  startupTimeout: 30000,
  drainTimeout: 10000,
  shutdownTimeout: 5000,
  runs: 1,
  baseline: true,
  baselineDuration: 5,
  mode: 'auto',
  emitReport: '',
  outDir: '.tmp/bench',
  display: process.env.DISPLAY || '',
  webkitMode: 'software',
  keepWorkdir: false,
  help: false
}

const NUMBER_FIELDS = {
  '--concurrency': 'concurrency',
  '--duration': 'duration',
  '--warmup': 'warmup',
  '--timeout': 'timeout',
  '--startup-timeout': 'startupTimeout',
  '--drain-timeout': 'drainTimeout',
  '--shutdown-timeout': 'shutdownTimeout',
  '--runs': 'runs',
  '--baseline-duration': 'baselineDuration'
}

const STRING_FIELDS = {
  '--app': 'app',
  '--mode': 'mode',
  '--emit-report': 'emitReport',
  '--out-dir': 'outDir',
  '--display': 'display',
  '--webkit-mode': 'webkitMode'
}

function parseArgs(argv) {
  const config = { ...DEFAULTS }
  for (let index = 0; index < argv.length; index += 1) {
    const raw = argv[index]
    const [flag, inline] = raw.includes('=') ? raw.split(/=(.*)/s, 2) : [raw, undefined]
    if (flag === '--no-baseline') {
      config.baseline = false
      continue
    }
    if (flag === '--keep-workdir') {
      config.keepWorkdir = true
      continue
    }
    if (flag === '--help') {
      config.help = true
      continue
    }
    const key = NUMBER_FIELDS[flag] || STRING_FIELDS[flag]
    if (!key) throw new BenchError(`未知参数：${raw}`, 2)
    const value = inline ?? argv[++index]
    if (value === undefined || value === '') throw new BenchError(`${flag} 需要一个值`, 2)
    config[key] = NUMBER_FIELDS[flag] ? Number(value) : value
    if (NUMBER_FIELDS[flag] && !Number.isSafeInteger(config[key])) {
      throw new BenchError(`${flag} 必须是整数`, 2)
    }
  }
  return config
}

function helpText() {
  return `Dingdong 代理电商靶站（perf-shop）混合负载基准

用法：
  node scripts/bench-shop.mjs [options]

口径：
  目标 tools/perf-shop（realistic 模式），HTTP 与 HTTPS 双 profile；
  混合负载权重：${workloadSummary().map((w) => `${w.id}=${w.weight}`).join(' ')}
  错误率 ≤ ${DEFAULT_THRESHOLDS.errorRateMax}，落库率 ≥ ${DEFAULT_THRESHOLDS.captureRateMin}，
  TLS 开销比（https.p99/http.p99）≤ ${DEFAULT_THRESHOLDS.tlsOverheadFactor}

常用参数：
  --runs <n>            运行次数（默认 1；make bench-shop 传 3）
  --concurrency <n>     并发数（默认 64）
  --duration <sec>      测量时长（默认 15）
  --warmup <sec>        预热时长（默认 3）
  --no-baseline         跳过直连基线
  --mode <mode>         auto | record | check（默认 auto：无阈值则 record）
  --emit-report <dir>   将 summary.json 与 metrics.md 写入报告目录
  --app <path>          被测 release 二进制
  --display <name>      X11 DISPLAY（默认继承环境）
  --out-dir <path>      结果目录（默认 .tmp/bench）
  --help                显示本帮助

前置：tools/perf-shop 已 make build；HTTPS 需 runtime/certs/shop-ca.crt 已生成。
退出码：0 PASS，1 不达标，2 参数错误，3 环境/启动失败。`
}

async function main() {
  let config
  try {
    config = parseArgs(process.argv.slice(2))
    if (config.help) {
      console.log(helpText())
      return 0
    }
    config.app = path.resolve(config.app)
    config.outDir = path.resolve(config.outDir)
    if (!['auto', 'record', 'check'].includes(config.mode)) {
      throw new BenchError(`--mode 只能是 auto|record|check，当前为 ${config.mode}`, 2)
    }
    assertDisplay(config.display)
    assertSqlite()
    if (!fs.existsSync(config.app)) {
      throw new BenchError(`找不到被测二进制：${config.app}\n请先执行 make build`, 3)
    }
  } catch (error) {
    if (error instanceof BenchError) {
      console.error(error.message)
      return error.exitCode
    }
    console.error(error.stack || error.message)
    return 1
  }

  const existingThresholds = loadThresholds()
  const mode = config.mode === 'auto' ? (existingThresholds ? 'check' : 'record') : config.mode
  if (mode === 'check' && !existingThresholds) {
    console.error('check 模式需要 thresholds.json，请先以 --mode record 建立基线')
    return 2
  }

  const sessionDir = path.join(config.outDir, `bench-shop-${timestamp()}`)
  fs.mkdirSync(sessionDir, { recursive: true })
  const binary = appMetadata(config.app)
  console.log('Dingdong proxy shop benchmark')
  console.log(`  app=${config.app}`)
  console.log(`  sha256=${binary.sha256}`)
  console.log(`  shop=${SHOP_DIR}`)
  console.log(`  workload=mixed-realistic concurrency=${config.concurrency} ` +
    `warmup=${config.warmup}s measure=${config.duration}s mode=${mode} session=${sessionDir}`)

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
      const run = await executeShopRun({ config, sessionDir, runIndex: index })
      runs.push(run)
      printRunLine(run)
    }
  } catch (error) {
    const exitCode = error instanceof BenchError ? error.exitCode : 1
    writeJson(path.join(sessionDir, 'error.json'), {
      status: 'ERROR',
      exitCode,
      message: error.message,
      stack: error.stack,
      at: new Date().toISOString(),
      config
    })
    console.error(`\nbenchmark failed: ${error.message}`)
    return exitCode
  }

  const thresholds = existingThresholds
  const summary = summarizeShopRuns(runs, { ...config, runs: config.runs, mode }, thresholds)
  const summaryPath = path.join(sessionDir, 'summary.json')
  writeJson(summaryPath, summary)

  if (mode === 'record') {
    if (summary.exitCode !== 0) {
      console.error('\nrecord 模式要求全部检查通过后才落阈值，本次存在失败项，未记录基线')
      printSummaryLine(summary, summaryPath)
      return summary.exitCode
    }
    saveThresholds(thresholdsFromSummary(summary))
    console.log('\n已记录基线阈值 -> scripts/bench/shop/thresholds.json')
  }
  printSummaryLine(summary, summaryPath)

  if (config.emitReport) {
    const reportDir = path.resolve(config.emitReport)
    fs.mkdirSync(reportDir, { recursive: true })
    writeJson(path.join(reportDir, 'summary.json'), summary)
    fs.writeFileSync(path.join(reportDir, 'metrics.md'), renderReportDataMd(summary))
    console.log(`  report=${reportDir}`)
  }
  return summary.exitCode
}

function printRunLine(run) {
  const parts = Object.values(run.profiles).map((profile) =>
    `${profile.profile}: ${profile.measure.successRps.toFixed(1)} rps ` +
    `p99=${profile.measure.latencyMs.p99.toFixed(2)}ms capture=${(profile.db.captureRate * 100).toFixed(2)}%`
  )
  console.log(`run ${run.runIndex}  ${parts.join('  |  ')}`)
}

function printSummaryLine(summary, summaryPath) {
  console.log(`\noverall ${summary.status}`)
  for (const [id, m] of Object.entries(summary.medians)) {
    console.log(`  ${id}: rps=${m.successRps.toFixed(1)} p50=${m.p50.toFixed(2)}ms ` +
      `p95=${m.p95.toFixed(2)}ms p99=${m.p99.toFixed(2)}ms error=${(m.errorRate * 100).toFixed(3)}%`)
  }
  if (summary.tlsOverhead != null) {
    console.log(`  tls-overhead=${summary.tlsOverhead}x (p99 https/http)`)
  }
  console.log(`  summary=${summaryPath}`)
}

main().then((exitCode) => {
  process.exitCode = exitCode
})
