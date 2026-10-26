import fs from 'node:fs'
import http from 'node:http'
import net from 'node:net'
import path from 'node:path'
import { spawn } from 'node:child_process'

import { BenchError, sleep, stripAnsi } from './util.mjs'

const APP_LOG = 'app.log'
const CLK_TCK = 100

export function startApp(config, workspace) {
  const logPath = path.join(workspace.runDir, APP_LOG)
  const logFd = fs.openSync(logPath, 'a')
  const child = spawn(config.app, [], {
    cwd: workspace.childCwd,
    env: workspace.env,
    detached: true,
    stdio: ['ignore', logFd, logFd]
  })
  fs.closeSync(logFd)

  const meta = {
    ...workspace.app,
    pid: child.pid,
    logPath,
    startedAt: new Date().toISOString(),
    exit: null
  }
  if (!child.pid) {
    throw new BenchError(`无法启动被测二进制：${config.app}`, 3)
  }
  child.once('exit', (code, signal) => {
    meta.exit = { code, signal, at: new Date().toISOString() }
  })
  return { child, meta }
}

export async function waitForReady(app, workspace, config) {
  const deadline = Date.now() + config.startupTimeout
  let lastError = null
  while (Date.now() < deadline) {
    if (app.meta.exit) {
      throw new BenchError(`应用提前退出（code=${app.meta.exit.code}, signal=${app.meta.exit.signal}）。\n${readTail(app.meta.logPath)}`, 3)
    }
    try {
      await tcpProbe('127.0.0.1', workspace.proxyPort, 500)
      const landing = await getLanding(workspace.proxyPort)
      if (landing.status === 200 && landing.body.includes('叮咚代理运行中')) {
        return Date.now() - Date.parse(app.meta.startedAt)
      }
      lastError = new Error(`landing status=${landing.status}`)
    } catch (error) {
      lastError = error
    }
    const log = readTail(app.meta.logPath, 120)
    if (/failed to bind proxy port|failed to autostart proxy/i.test(log)) {
      throw new BenchError(`代理启动失败：\n${readTail(app.meta.logPath)}`, 3)
    }
    await sleep(250)
  }
  const reason = lastError ? `：${lastError.message}` : ''
  throw new BenchError(`等待代理就绪超时（${config.startupTimeout}ms）${reason}\n${readTail(app.meta.logPath)}`, 3)
}

function tcpProbe(host, port, timeoutMs) {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port })
    let done = false
    const finish = (error) => {
      if (done) return
      done = true
      socket.destroy()
      if (error) reject(error)
      else resolve()
    }
    socket.once('connect', () => finish())
    socket.once('error', (error) => finish(error))
    socket.setTimeout(timeoutMs, () => finish(new Error('tcp timeout')))
  })
}

function getLanding(port) {
  return new Promise((resolve, reject) => {
    const request = http.get({
      host: '127.0.0.1',
      port,
      path: '/',
      headers: { Host: `127.0.0.1:${port}`, Connection: 'close' },
      timeout: 1500
    }, (response) => {
      let body = ''
      response.setEncoding('utf8')
      response.on('data', (chunk) => { body += chunk })
      response.on('end', () => resolve({ status: response.statusCode, body }))
    })
    request.once('error', reject)
    request.once('timeout', () => request.destroy(new Error('landing timeout')))
  })
}

export function startProcSampler(pid) {
  const samples = []
  let timer = null
  const read = () => {
    try {
      const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8')
      const close = stat.lastIndexOf(')')
      const fields = stat.slice(close + 2).trim().split(/\s+/)
      const ticks = Number(fields[11]) + Number(fields[12])
      const status = fs.readFileSync(`/proc/${pid}/status`, 'utf8')
      const rss = status.match(/VmRSS:\s+(\d+)\s+kB/)
      samples.push({ at: Date.now(), ticks, rss: rss ? Number(rss[1]) * 1024 : 0 })
    } catch {
      // process may have exited
    }
  }
  read()
  timer = setInterval(read, 1000)
  timer.unref()
  return {
    stop() {
      if (timer) clearInterval(timer)
      timer = null
    },
    summary() {
      if (samples.length === 0) {
        return { scope: 'main-pid', cpuAvgPercent: 0, cpuPeakPercent: 0, rssStartBytes: 0, rssPeakBytes: 0, rssEndBytes: 0 }
      }
      const first = samples[0]
      const last = samples[samples.length - 1]
      const seconds = (last.at - first.at) / 1000
      const cpuAvg = seconds > 0 ? ((last.ticks - first.ticks) / CLK_TCK / seconds) * 100 : 0
      let cpuPeak = 0
      let rssPeak = 0
      for (let index = 1; index < samples.length; index += 1) {
        const previous = samples[index - 1]
        const current = samples[index]
        const deltaSeconds = (current.at - previous.at) / 1000
        if (deltaSeconds > 0) {
          cpuPeak = Math.max(cpuPeak, ((current.ticks - previous.ticks) / CLK_TCK / deltaSeconds) * 100)
        }
        rssPeak = Math.max(rssPeak, current.rss)
      }
      return {
        scope: 'main-pid',
        cpuAvgPercent: round(cpuAvg),
        cpuPeakPercent: round(cpuPeak),
        rssStartBytes: first.rss,
        rssPeakBytes: rssPeak,
        rssEndBytes: last.rss
      }
    }
  }
}

export async function stopApp(app, timeoutMs) {
  if (!app || !app.meta || app.meta.exit) {
    return { forcedKill: false, alive: false, exit: app?.meta?.exit ?? null }
  }
  const pid = app.meta.pid
  try {
    process.kill(-pid, 'SIGTERM')
  } catch (error) {
    if (error.code !== 'ESRCH') throw error
  }
  const deadline = Date.now() + timeoutMs
  while (!app.meta.exit && Date.now() < deadline) await sleep(100)

  let forcedKill = false
  if (!app.meta.exit) {
    forcedKill = true
    try { process.kill(-pid, 'SIGKILL') } catch (error) { if (error.code !== 'ESRCH') throw error }
    const killDeadline = Date.now() + 2000
    while (!app.meta.exit && Date.now() < killDeadline) await sleep(100)
  }

  let alive = false
  try {
    process.kill(-pid, 0)
    alive = true
  } catch (error) {
    if (error.code !== 'ESRCH') alive = true
  }
  return { forcedKill, alive, exit: app.meta.exit }
}

export function scanLog(logPath) {
  const patterns = [
    { id: 'persist', regex: /failed to persist proxied (request|response)/i },
    { id: 'panic', regex: /panic/i },
    { id: 'error', regex: /\bERROR\b/ },
    { id: 'emit', regex: /failed to emit tauri event/i }
  ]
  if (!fs.existsSync(logPath)) {
    return { path: logPath, bytes: 0, matches: [] }
  }
  const raw = fs.readFileSync(logPath, 'utf8')
  const lines = stripAnsi(raw).split('\n')
  const matches = patterns.map((pattern) => {
    const hitLines = lines.filter((line) => pattern.regex.test(line))
    return { id: pattern.id, count: hitLines.length, lines: hitLines.slice(0, 5) }
  }).filter((entry) => entry.count > 0)
  return { path: logPath, bytes: Buffer.byteLength(raw), matches }
}

export function readTail(logPath, lines = 30) {
  if (!fs.existsSync(logPath)) return ''
  const content = fs.readFileSync(logPath, 'utf8')
  return content.split('\n').slice(-lines).join('\n')
}

export function cleanupWorkspace(workDir, keep) {
  if (!workDir || keep) return
  try {
    fs.rmSync(workDir, { recursive: true, force: true })
  } catch {
    // best effort
  }
}

function round(value) {
  return Math.round(value * 100) / 100
}
