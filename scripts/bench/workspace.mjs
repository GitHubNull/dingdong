import crypto from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

import { BenchError } from './util.mjs'

export function assertDisplay(display) {
  if (!display) {
    throw new BenchError('没有可用的 DISPLAY。请先启动桌面会话，或使用 Xephyr，例如：\nXephyr :2 -screen 1600x1200 -ac -noreset & DISPLAY=:2 metacity &', 3)
  }
  if (display.startsWith(':')) {
    const screen = display.slice(1).split('.')[0]
    if (!fs.existsSync(`/tmp/.X11-unix/X${screen}`)) {
      throw new BenchError(`DISPLAY=${display} 不存在。请启动桌面会话，或使用 Xephyr 后重试。`, 3)
    }
  }
}

export function assertSqlite() {
  const result = spawnSync('sqlite3', ['--version'], { encoding: 'utf8' })
  if (result.error || result.status !== 0) {
    throw new BenchError('找不到 sqlite3 CLI，无法校验抓包落库。请安装 sqlite3。', 3)
  }
}

export function appMetadata(appPath) {
  const stat = fs.statSync(appPath)
  const hash = crypto.createHash('sha256').update(fs.readFileSync(appPath)).digest('hex')
  return {
    path: appPath,
    sha256: hash,
    size: stat.size,
    mtime: stat.mtime.toISOString()
  }
}

export async function prepareWorkspace(config, runDir) {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dingdong-bench-'))
  const childCwd = path.join(workDir, 'run')
  const appDataDir = path.join(workDir, 'app-data')
  const xdgData = path.join(workDir, 'xdg', 'data')
  const xdgCache = path.join(workDir, 'xdg', 'cache')
  const xdgConfig = path.join(workDir, 'xdg', 'config')
  const dbPath = path.join(appDataDir, 'data', 'dingdong.db')

  for (const directory of [runDir, childCwd, path.dirname(dbPath), xdgData, xdgCache, xdgConfig]) {
    fs.mkdirSync(directory, { recursive: true })
  }
  fs.writeFileSync(dbPath, '')
  assertNoLegacyAncestor(childCwd)

  const proxyPort = config.proxyPort || (await findFreePort())
  const env = buildChildEnv(config, { appDataDir, xdgData, xdgCache, xdgConfig, proxyPort })

  return {
    workDir,
    runDir,
    childCwd,
    appDataDir,
    dbPath,
    proxyPort,
    env,
    app: appMetadata(config.app)
  }
}

function assertNoLegacyAncestor(directory) {
  const ancestors = []
  let current = path.resolve(directory)
  while (true) {
    ancestors.push(current)
    const parent = path.dirname(current)
    if (parent === current) break
    current = parent
  }
  for (const root of ancestors) {
    if (fs.existsSync(path.join(root, 'data', 'goditing.db')) ||
        fs.existsSync(path.join(root, 'data', 'dingdong.db')) ||
        fs.existsSync(path.join(root, 'certs', 'ca.crt'))) {
      throw new BenchError(`临时目录的祖先 ${root} 含 legacy 数据，可能污染基准；请把 TMPDIR 指向干净目录。`, 3)
    }
  }
}

async function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.unref()
    server.once('error', reject)
    server.listen(0, '0.0.0.0', () => {
      const port = server.address().port
      server.close(() => resolve(port))
    })
  })
}

function buildChildEnv(config, paths) {
  const env = { ...process.env }
  for (const key of [
    'DINGDONG_AUTOSTART_INTERCEPT',
    'DINGDONG_LEGACY_DIR',
    'HTTP_PROXY',
    'HTTPS_PROXY',
    'ALL_PROXY',
    'http_proxy',
    'https_proxy',
    'all_proxy'
  ]) {
    delete env[key]
  }
  env.DINGDONG_DATA_DIR = paths.appDataDir
  env.DINGDONG_AUTOSTART_PROXY = '1'
  env.DINGDONG_PROXY_PORT = String(paths.proxyPort)
  env.XDG_DATA_HOME = paths.xdgData
  env.XDG_CACHE_HOME = paths.xdgCache
  env.XDG_CONFIG_HOME = paths.xdgConfig
  env.DISPLAY = config.display
  env.GDK_BACKEND = 'x11'
  env.NO_PROXY = '127.0.0.1,localhost'
  env.no_proxy = env.NO_PROXY
  env.RUST_LOG = env.RUST_LOG || 'warn'
  if (config.webkitMode === 'software') {
    env.WEBKIT_DISABLE_COMPOSITING_MODE = '1'
    env.WEBKIT_DISABLE_DMABUF_RENDERER = '1'
  }
  return env
}
