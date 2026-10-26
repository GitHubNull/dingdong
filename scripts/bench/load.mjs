import http from 'node:http'

import { percentile } from './util.mjs'

export async function startOrigin({ port = 0, responseBytes = 1024 } = {}) {
  let hits = 0
  let connections = 0
  const body = Buffer.alloc(responseBytes, 0x78)
  const server = http.createServer((_request, response) => {
    hits += 1
    response.writeHead(200, {
      'Content-Type': 'text/plain',
      'Content-Length': body.length,
      Connection: 'keep-alive'
    })
    response.end(body)
  })
  server.keepAliveTimeout = 65000
  server.headersTimeout = 66000
  server.maxRequestsPerSocket = 0
  server.on('connection', () => { connections += 1 })

  await new Promise((resolve, reject) => {
    const onError = (error) => {
      server.off('listening', onListening)
      reject(error)
    }
    const onListening = () => {
      server.off('error', onError)
      resolve()
    }
    server.once('error', onError)
    server.once('listening', onListening)
    server.listen(port, '127.0.0.1')
  })

  return {
    port: server.address().port,
    hits: () => hits,
    connections: () => connections,
    close: () => new Promise((resolve) => {
      if (typeof server.closeAllConnections === 'function') server.closeAllConnections()
      server.close(() => resolve())
      setTimeout(resolve, 2000).unref()
    })
  }
}

export async function runPhase({
  proxyPort,
  originPort,
  concurrency,
  durationMs,
  timeoutMs,
  responseBytes
}) {
  const agent = new http.Agent({
    keepAlive: true,
    maxSockets: concurrency,
    maxFreeSockets: concurrency,
    scheduling: 'fifo'
  })
  let socketsCreated = 0
  const originalCreateSocket = agent.createSocket.bind(agent)
  agent.createSocket = (...args) => {
    socketsCreated += 1
    return originalCreateSocket(...args)
  }

  const stats = {
    attempted: 0,
    completed: 0,
    success: 0,
    statusCodes: {},
    errorKinds: {},
    latencies: []
  }
  const deadline = Date.now() + durationMs
  const startWall = performance.now()

  const workers = Array.from({ length: concurrency }, async () => {
    while (Date.now() < deadline) {
      stats.attempted += 1
      const result = await requestOnce({
        proxyPort,
        originPort,
        timeoutMs,
        responseBytes,
        agent
      })
      stats.completed += 1
      stats.latencies.push(result.latencyMs)
      if (result.kind === 'success') {
        stats.success += 1
        stats.statusCodes[200] = (stats.statusCodes[200] || 0) + 1
      } else if (result.kind === 'non2xx') {
        stats.statusCodes[result.status] = (stats.statusCodes[result.status] || 0) + 1
        stats.errorKinds[`http_${result.status}`] = (stats.errorKinds[`http_${result.status}`] || 0) + 1
      } else if (result.kind === 'invalid-body') {
        stats.statusCodes[result.status] = (stats.statusCodes[result.status] || 0) + 1
        stats.errorKinds.invalid_body = (stats.errorKinds.invalid_body || 0) + 1
      } else {
        stats.errorKinds[result.errorKind] = (stats.errorKinds[result.errorKind] || 0) + 1
      }
    }
  })

  await Promise.all(workers)
  agent.destroy()
  const wallMs = performance.now() - startWall
  const sorted = [...stats.latencies].sort((a, b) => a - b)
  const mean = sorted.length > 0 ? sorted.reduce((sum, value) => sum + value, 0) / sorted.length : 0
  const attempted = stats.attempted
  const success = stats.success
  return {
    durationMs,
    wallMs: round(wallMs),
    attempted,
    completed: stats.completed,
    success,
    errors: attempted - success,
    errorRate: attempted > 0 ? (attempted - success) / attempted : 0,
    successRps: round(success / (durationMs / 1000)),
    attemptRps: round(attempted / (durationMs / 1000)),
    wallRps: wallMs > 0 ? round((success * 1000) / wallMs) : 0,
    latencyMs: {
      mean: round(mean),
      p50: round(percentile(sorted, 0.5)),
      p95: round(percentile(sorted, 0.95)),
      p99: round(percentile(sorted, 0.99)),
      max: round(sorted[sorted.length - 1] || 0)
    },
    statusCodes: stats.statusCodes,
    errorKinds: stats.errorKinds,
    clientSocketsCreated: socketsCreated
  }
}

function requestOnce({ proxyPort, originPort, timeoutMs, responseBytes, agent }) {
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

    const options = proxyPort
      ? {
          host: '127.0.0.1',
          port: proxyPort,
          method: 'GET',
          path: `http://127.0.0.1:${originPort}/bench`,
          headers: { Host: `127.0.0.1:${originPort}`, Accept: '*/*', Connection: 'keep-alive' },
          agent
        }
      : {
          host: '127.0.0.1',
          port: originPort,
          method: 'GET',
          path: '/bench',
          headers: { Host: `127.0.0.1:${originPort}`, Accept: '*/*', Connection: 'keep-alive' },
          agent
        }

    const request = http.request(options, (response) => {
      let bytes = 0
      response.on('data', (chunk) => { bytes += chunk.length })
      response.on('end', () => {
        if (response.statusCode !== 200) {
          finish({ kind: 'non2xx', status: response.statusCode, bytes })
        } else if (bytes !== responseBytes) {
          finish({ kind: 'invalid-body', status: response.statusCode, bytes })
        } else {
          finish({ kind: 'success', status: response.statusCode, bytes })
        }
      })
      response.on('error', (error) => {
        finish({ kind: 'error', errorKind: classifyError(error, timedOut), status: 0, bytes })
      })
      response.on('aborted', () => {
        finish({ kind: 'error', errorKind: 'aborted', status: 0, bytes })
      })
    })
    request.on('error', (error) => {
      finish({ kind: 'error', errorKind: classifyError(error, timedOut), status: 0, bytes: 0 })
    })
    timer = setTimeout(() => {
      timedOut = true
      request.destroy(new Error('ETIMEDOUT'))
    }, timeoutMs)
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
  return code || 'other'
}

function round(value) {
  return Math.round(value * 100) / 100
}
