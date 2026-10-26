import http from 'node:http'
import https from 'node:https'
import tls from 'node:tls'
import zlib from 'node:zlib'

import { percentile } from '../util.mjs'
import { pickEndpoint } from './endpoints.mjs'

export async function runMixedPhase({
  proxyPort,
  targetPort,
  scheme,
  rng,
  concurrency,
  durationMs,
  timeoutMs
}) {
  const agent = makeAgent({ proxyPort, targetPort, scheme, concurrency })
  const stats = newPhaseStats()
  const deadline = Date.now() + durationMs
  const startWall = performance.now()
  let orderChain = Promise.resolve()

  const workers = Array.from({ length: concurrency }, async () => {
    while (Date.now() < deadline) {
      const endpoint = pickEndpoint(rng)
      const invoke = () => requestOnce({ endpoint, rng, agent, proxyPort, targetPort, scheme, timeoutMs })
        .then((result) => recordResult(stats, endpoint, result))
      if (endpoint.serialized) {
        const queued = orderChain.then(invoke)
        orderChain = queued.then(() => {}, () => {})
        await queued
      } else {
        await invoke()
      }
    }
  })

  await Promise.all(workers)
  agent.destroy()
  return finalizePhase(stats, durationMs, performance.now() - startWall)
}

function makeAgent({ proxyPort, targetPort, scheme, concurrency }) {
  const common = { keepAlive: true, maxSockets: concurrency, maxFreeSockets: concurrency, scheduling: 'fifo' }
  if (scheme === 'http') {
    return new http.Agent(common)
  }
  const agent = new https.Agent({ ...common, rejectUnauthorized: false })
  if (proxyPort) {
    agent.createConnection = (_options, callback) => {
      tunnelTls(proxyPort, targetPort).then((socket) => callback(null, socket), callback)
    }
  }
  return agent
}

function tunnelTls(proxyPort, targetPort) {
  return new Promise((resolve, reject) => {
    const request = http.request({
      host: '127.0.0.1',
      port: proxyPort,
      method: 'CONNECT',
      path: `127.0.0.1:${targetPort}`,
      headers: { Host: `127.0.0.1:${targetPort}` },
      timeout: 10000
    })
    request.once('connect', (response, socket) => {
      if (response.statusCode !== 200) {
        socket.destroy()
        reject(new Error(`CONNECT ${response.statusCode}`))
        return
      }
      const tlsSocket = tls.connect({
        socket,
        servername: '127.0.0.1',
        rejectUnauthorized: false
      }, () => resolve(tlsSocket))
      tlsSocket.once('error', reject)
    })
    request.once('error', reject)
    request.once('timeout', () => request.destroy(new Error('CONNECT timeout')))
    request.end()
  })
}

function requestOnce({ endpoint, rng, agent, proxyPort, targetPort, scheme, timeoutMs }) {
  return new Promise((resolve) => {
    const started = performance.now()
    let settled = false
    let timer = null
    let timedOut = false
    const finish = (result) => {
      if (settled) return
      settled = true
      if (timer) clearTimeout(timer)
      resolve({ ...result, latencyMs: performance.now() - started })
    }

    const reqOptions = endpoint.makeRequest(rng)
    const headers = {
      Host: `127.0.0.1:${targetPort}`,
      Accept: '*/*',
      'Accept-Encoding': 'gzip',
      Connection: 'keep-alive',
      ...reqOptions.headers
    }
    const options = proxyPort && scheme === 'http'
      ? { host: '127.0.0.1', port: proxyPort, method: reqOptions.method, path: `http://127.0.0.1:${targetPort}${reqOptions.path}`, headers, agent }
      : { host: '127.0.0.1', port: targetPort, method: reqOptions.method, path: reqOptions.path, headers, agent }

    const transport = scheme === 'https' ? https : http
    const request = transport.request(options, (response) => {
      const chunks = []
      response.on('data', (chunk) => chunks.push(chunk))
      response.on('end', () => {
        const encoded = Buffer.concat(chunks)
        let body = encoded
        let gzipped = false
        if (String(response.headers['content-encoding'] || '').includes('gzip')) {
          gzipped = true
          try {
            body = zlib.gunzipSync(encoded)
          } catch {
            finish({ kind: 'error', errorKind: 'gzip_error', status: response.statusCode, gzipped })
            return
          }
        }
        if (response.statusCode !== 200 && response.statusCode !== 201) {
          finish({ kind: 'non2xx', status: response.statusCode, gzipped })
          return
        }
        const invalid = endpoint.validate(response.statusCode, response.headers, body)
        finish(invalid
          ? { kind: 'invalid-body', errorKind: `invalid:${invalid}`, status: response.statusCode, gzipped }
          : { kind: 'success', status: response.statusCode, gzipped })
      })
      response.on('error', (error) => finish({ kind: 'error', errorKind: classifyError(error, timedOut), status: 0, gzipped: false }))
      response.on('aborted', () => finish({ kind: 'error', errorKind: 'aborted', status: 0, gzipped: false }))
    })
    request.on('error', (error) => {
      finish({ kind: 'error', errorKind: classifyError(error, timedOut), status: 0, gzipped: false })
    })
    timer = setTimeout(() => {
      timedOut = true
      request.destroy(new Error('ETIMEDOUT'))
    }, timeoutMs)
    if (reqOptions.body) request.write(reqOptions.body)
    request.end()
  })
}

function classifyError(error, timedOut) {
  if (timedOut) return 'timeout'
  const code = error?.code
  if (code === 'ECONNRESET') return 'conn_reset'
  if (code === 'ECONNREFUSED') return 'conn_refused'
  if (code === 'EPIPE') return 'pipe'
  if (code === 'ENOTFOUND') return 'dns'
  if (error?.message?.startsWith('CONNECT')) return 'connect_tunnel'
  return code || error?.message || 'other'
}

function newPhaseStats() {
  return {
    attempted: 0,
    success: 0,
    latencies: [],
    gzipCount: 0,
    statusCodes: {},
    errorKinds: {},
    byEndpoint: {}
  }
}

function recordResult(stats, endpoint, result) {
  stats.attempted += 1
  stats.latencies.push(result.latencyMs)
  if (result.gzipped) stats.gzipCount += 1
  let per = stats.byEndpoint[endpoint.id]
  if (!per) {
    per = { attempted: 0, success: 0, latencies: [], rejected: 0 }
    stats.byEndpoint[endpoint.id] = per
  }
  per.attempted += 1
  if (result.kind === 'non2xx' && endpoint.id === 'order' && result.status === 409) {
    per.rejected += 1
    per.success += 1
    per.latencies.push(result.latencyMs)
    stats.success += 1
    stats.statusCodes[result.status] = (stats.statusCodes[result.status] || 0) + 1
    stats.rejectedOrders = (stats.rejectedOrders || 0) + 1
    return
  }
  if (result.kind === 'success') {
    stats.success += 1
    per.success += 1
    per.latencies.push(result.latencyMs)
    stats.statusCodes[result.status] = (stats.statusCodes[result.status] || 0) + 1
    return
  }
  stats.statusCodes[result.status] = (stats.statusCodes[result.status] || 0) + 1
  const kind = result.kind === 'non2xx' ? `http_${result.status}` : result.errorKind
  stats.errorKinds[kind] = (stats.errorKinds[kind] || 0) + 1
}

function finalizePhase(stats, durationMs, wallMs) {
  const sorted = [...stats.latencies].sort((a, b) => a - b)
  const byEndpoint = {}
  for (const [id, per] of Object.entries(stats.byEndpoint)) {
    const lat = [...per.latencies].sort((a, b) => a - b)
    byEndpoint[id] = {
      attempted: per.attempted,
      success: per.success,
      rejected: per.rejected,
      rps: round(per.success / (durationMs / 1000)),
      p50: round(percentile(lat, 0.5)),
      p99: round(percentile(lat, 0.99))
    }
  }
  return {
    durationMs,
    wallMs: round(wallMs),
    attempted: stats.attempted,
    success: stats.success,
    errors: stats.attempted - stats.success,
    errorRate: stats.attempted > 0 ? (stats.attempted - stats.success) / stats.attempted : 0,
    successRps: round(stats.success / (durationMs / 1000)),
    wallRps: wallMs > 0 ? round((stats.success * 1000) / wallMs) : 0,
    latencyMs: {
      mean: round(sorted.reduce((sum, v) => sum + v, 0) / (sorted.length || 1)),
      p50: round(percentile(sorted, 0.5)),
      p95: round(percentile(sorted, 0.95)),
      p99: round(percentile(sorted, 0.99)),
      max: round(sorted[sorted.length - 1] || 0)
    },
    statusCodes: stats.statusCodes,
    errorKinds: stats.errorKinds,
    gzipCount: stats.gzipCount,
    rejectedOrders: stats.rejectedOrders || 0,
    byEndpoint
  }
}

function round(value) {
  return Math.round(value * 100) / 100
}
