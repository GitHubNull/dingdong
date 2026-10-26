import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { BenchError } from './util.mjs'

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url))
export const REPO_ROOT = path.resolve(SCRIPT_DIR, '../..')

export const DEFAULTS = {
  app: path.join(REPO_ROOT, 'frontend/src-tauri/target/release/dingdong'),
  proxyPort: 0,
  originPort: 0,
  duration: 15,
  warmup: 3,
  concurrency: 64,
  responseBytes: 1024,
  targetRps: 500,
  timeout: 10000,
  startupTimeout: 30000,
  drainTimeout: 10000,
  shutdownTimeout: 5000,
  runs: 1,
  baseline: true,
  baselineDuration: 5,
  baselineFactor: 2,
  outDir: path.join(REPO_ROOT, '.tmp/bench'),
  display: process.env.DISPLAY || '',
  webkitMode: 'software',
  keepWorkdir: false,
  verbose: false,
  help: false
}

const NUMBER_FIELDS = {
  '--proxy-port': 'proxyPort',
  '--origin-port': 'originPort',
  '--duration': 'duration',
  '--warmup': 'warmup',
  '--concurrency': 'concurrency',
  '--response-bytes': 'responseBytes',
  '--target-rps': 'targetRps',
  '--timeout': 'timeout',
  '--startup-timeout': 'startupTimeout',
  '--drain-timeout': 'drainTimeout',
  '--shutdown-timeout': 'shutdownTimeout',
  '--runs': 'runs',
  '--baseline-duration': 'baselineDuration',
  '--baseline-factor': 'baselineFactor'
}

const STRING_FIELDS = {
  '--app': 'app',
  '--out-dir': 'outDir',
  '--display': 'display',
  '--webkit-mode': 'webkitMode'
}

const BOOLEAN_FIELDS = {
  '--baseline': ['baseline', true],
  '--no-baseline': ['baseline', false],
  '--keep-workdir': ['keepWorkdir', true],
  '--verbose': ['verbose', true],
  '--help': ['help', true]
}

export class UsageError extends BenchError {
  constructor(message) {
    super(message, 2)
    this.name = 'UsageError'
  }
}

export function parseArgs(argv) {
  const config = { ...DEFAULTS }
  for (let index = 0; index < argv.length; index += 1) {
    const raw = argv[index]
    const [flag, inline] = raw.includes('=') ? raw.split(/=(.*)/s, 2) : [raw, undefined]
    if (BOOLEAN_FIELDS[flag]) {
      const [key, value] = BOOLEAN_FIELDS[flag]
      config[key] = value
      continue
    }
    if (NUMBER_FIELDS[flag] || STRING_FIELDS[flag]) {
      const value = inline ?? argv[++index]
      if (value === undefined || value === '') throw new UsageError(`${flag} 需要一个值`)
      if (NUMBER_FIELDS[flag]) {
        const parsed = Number(value)
        if (!Number.isSafeInteger(parsed)) throw new UsageError(`${flag} 必须是整数`)
        config[NUMBER_FIELDS[flag]] = parsed
      } else {
        config[STRING_FIELDS[flag]] = value
      }
      continue
    }
    throw new UsageError(`未知参数：${raw}`)
  }
  config.app = path.resolve(config.app)
  config.outDir = path.resolve(config.outDir)
  return config
}

export function validateConfig(config) {
  const int = (name, min, max) => {
    const value = config[name]
    if (!Number.isSafeInteger(value) || value < min || value > max) {
      throw new UsageError(`${name} 必须在 ${min}..${max} 之间，当前为 ${value}`)
    }
  }
  int('proxyPort', 0, 65535)
  int('originPort', 0, 65535)
  int('duration', 1, 600)
  int('warmup', 0, 300)
  int('concurrency', 1, 512)
  int('responseBytes', 1, 1048576)
  int('targetRps', 1, 1000000)
  int('timeout', 100, 300000)
  int('startupTimeout', 1000, 120000)
  int('drainTimeout', 100, 60000)
  int('shutdownTimeout', 500, 30000)
  int('runs', 1, 10)
  int('baselineDuration', 1, 300)
  if (!Number.isFinite(config.baselineFactor) || config.baselineFactor <= 1) {
    throw new UsageError('baselineFactor 必须大于 1')
  }
  if (!['software', 'default'].includes(config.webkitMode)) {
    throw new UsageError('webkitMode 只能是 software 或 default')
  }
  for (const [name, port] of [['proxyPort', config.proxyPort], ['originPort', config.originPort]]) {
    if (port !== 0 && [8888, 1420, 5173].includes(port)) {
      throw new UsageError(`${name}=${port} 与常用端口冲突，请使用 0 或其它端口`)
    }
  }
  if (config.proxyPort !== 0 && config.proxyPort === config.originPort) {
    throw new UsageError('proxyPort 与 originPort 不能相同')
  }
  if (!fs.existsSync(config.app)) {
    throw new BenchError(`找不到被测二进制：${config.app}\n请先执行 make build`, 3)
  }
  try {
    fs.accessSync(config.app, fs.constants.X_OK)
  } catch {
    throw new BenchError(`被测二进制不可执行：${config.app}`, 3)
  }
}

export function helpText() {
  return `Dingdong 代理端到端吞吐量基准

用法：
  node scripts/bench-proxy.mjs [options]

默认口径：
  HTTP/1.1 keep-alive、64 并发、1KB 响应、3s 预热 + 15s 测量
  成功 RPS ≥ 500、错误率 ≤ 0.1%、请求落库率 ≥ 99.9%

常用参数：
  --app <path>               被测 release 二进制
  --concurrency <n>          并发数（默认 64）
  --duration <sec>           测量时长（默认 15）
  --warmup <sec>             预热时长（默认 3）
  --response-bytes <n>       响应大小（默认 1024）
  --target-rps <n>           目标 RPS（默认 500）
  --runs <n>                 运行次数（默认 1）
  --no-baseline              跳过直连基线
  --proxy-port <port>        代理端口（默认自动）
  --origin-port <port>       源站端口（默认自动）
  --out-dir <path>           结果目录（默认 .tmp/bench）
  --display <name>           X11 DISPLAY（默认继承环境）
  --webkit-mode <mode>       software | default（默认 software）
  --keep-workdir             保留临时数据目录
  --help                     显示本帮助

需要可用的 X11 显示（脚本不启动 X server）。
退出码：0 PASS，1 指标不达标，2 参数错误，3 环境/启动失败，4 基线不足。`
}
