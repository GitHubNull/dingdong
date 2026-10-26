import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import net from 'node:net'
import path from 'node:path'
import { spawn } from 'node:child_process'

import { BenchError, sleep } from '../util.mjs'
import { SHOP_BINARY, SHOP_CA_PATH, SHOP_DIR, SHOP_DIST } from './profile.mjs'

export function ensureBuilt() {
  if (!fs.existsSync(SHOP_BINARY)) {
    throw new BenchError(
      `找不到靶站二进制：${SHOP_BINARY}\n请先执行：cd tools/perf-shop && make install && make build`,
      3
    )
  }
}

export async function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer()
    server.unref()
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port
      server.close(() => resolve(port))
    })
  })
}

export async function startTarget({ scheme, port, workDir, startupTimeout }) {
  const logPath = path.join(workDir, `shop-${scheme}.log`)
  const logFd = fs.openSync(logPath, 'a')
  const child = spawn(SHOP_BINARY, ['--scheme', scheme, '--mode', 'realistic', '--addr', `127.0.0.1:${port}`], {
    cwd: workDir,
    env: {
      ...process.env,
      SHOP_DIST,
      SHOP_DB: path.join(workDir, `shop-${scheme}.db`),
      SHOP_RUNTIME: path.join(SHOP_DIR, 'runtime')
    },
    detached: true,
    stdio: ['ignore', logFd, logFd]
  })
  fs.closeSync(logFd)
  if (!child.pid) {
    throw new BenchError(`无法启动靶站：${SHOP_BINARY}`, 3)
  }
  const meta = { pid: child.pid, logPath, exit: null }
  child.once('exit', (code, signal) => {
    meta.exit = { code, signal, at: new Date().toISOString() }
  })

  const deadline = Date.now() + startupTimeout
  let lastError = null
  while (Date.now() < deadline) {
    if (meta.exit) {
      throw new BenchError(`靶站提前退出（code=${meta.exit.code}），日志：${logPath}`, 3)
    }
    if (scheme === 'https' && !fs.existsSync(SHOP_CA_PATH)) {
      await sleep(250)
      continue
    }
    try {
      const health = await probeHealth(scheme, port)
      if (health.ok) return { meta, port, scheme, close: () => stopTarget(meta) }
      lastError = new Error(`health status=${health.status}`)
    } catch (error) {
      lastError = error
    }
    await sleep(250)
  }
  throw new BenchError(`等待靶站就绪超时（${startupTimeout}ms）：${lastError?.message ?? ''}，日志：${logPath}`, 3)
}

function probeHealth(scheme, port) {
  return new Promise((resolve, reject) => {
    const transport = scheme === 'https' ? https : http
    const request = transport.get({
      host: '127.0.0.1',
      port,
      path: '/api/health',
      rejectUnauthorized: false,
      timeout: 1500
    }, (response) => {
      response.resume()
      response.on('end', () => resolve({ ok: response.statusCode === 200, status: response.statusCode }))
    })
    request.once('error', reject)
    request.once('timeout', () => request.destroy(new Error('health timeout')))
  })
}

async function stopTarget(meta) {
  if (!meta || meta.exit) return
  try {
    process.kill(-meta.pid, 'SIGTERM')
  } catch (error) {
    if (error.code !== 'ESRCH') throw error
  }
  const deadline = Date.now() + 5000
  while (!meta.exit && Date.now() < deadline) await sleep(100)
  if (!meta.exit) {
    try { process.kill(-meta.pid, 'SIGKILL') } catch (error) { if (error.code !== 'ESRCH') throw error }
  }
}
