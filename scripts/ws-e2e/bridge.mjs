import fs from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { BenchError, sleep } from '../bench/util.mjs'

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url))
export const REPO_ROOT = path.resolve(MODULE_DIR, '../..')
export const TOKEN_PATH = path.join(
  REPO_ROOT,
  'frontend/src-tauri/target/dingdong-web-debug.json'
)

export function removeStaleToken(tokenPath = TOKEN_PATH) {
  try { fs.rmSync(tokenPath, { force: true }) } catch { /* ignore */ }
}

export async function waitForBridgeToken(tokenPath = TOKEN_PATH, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    try {
      const parsed = JSON.parse(fs.readFileSync(tokenPath, 'utf8'))
      if (parsed.token && parsed.port) return parsed
    } catch {
      // not written yet
    }
    await sleep(100)
  }
  throw new BenchError(
    `等待调试桥 token 超时：${tokenPath}\n确认使用 debug 构建并设置 DINGDONG_WEB_DEBUG=1`,
    3
  )
}

export function createBridge({ token, port }) {
  async function invoke(name, args = {}) {
    return requestJson({
      port,
      path: '/invoke',
      method: 'POST',
      headers: {
        Host: `127.0.0.1:${port}`,
        Origin: 'http://127.0.0.1:1420',
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: { name, args }
    })
  }
  return { port, token, invoke }
}

export async function targetStats(shopPort) {
  return requestJson({
    transport: https,
    port: shopPort,
    path: '/api/ws/stats',
    method: 'GET',
    insecure: true
  })
}

export async function resetTargetStats(shopPort) {
  return requestJson({
    transport: https,
    port: shopPort,
    path: '/api/ws/stats/reset',
    method: 'POST',
    insecure: true
  })
}

function requestJson({
  transport = http,
  port,
  path: requestPath,
  method,
  headers = {},
  body,
  insecure = false
}) {
  return new Promise((resolve, reject) => {
    const request = transport.request({
      host: '127.0.0.1',
      port,
      path: requestPath,
      method,
      headers,
      timeout: 5000,
      ...(insecure ? { rejectUnauthorized: false } : {})
    }, (response) => {
      let data = ''
      response.setEncoding('utf8')
      response.on('data', (chunk) => { data += chunk })
      response.on('end', () => {
        let parsed = null
        try { parsed = data ? JSON.parse(data) : null } catch { /* keep null */ }
        if (response.statusCode !== 200) {
          reject(new Error(`HTTP ${response.statusCode} ${requestPath}: ${data}`))
          return
        }
        resolve(parsed)
      })
    })
    request.once('error', reject)
    request.once('timeout', () => request.destroy(new Error(`timeout ${requestPath}`)))
    if (body !== undefined) request.write(JSON.stringify(body))
    request.end()
  })
}
