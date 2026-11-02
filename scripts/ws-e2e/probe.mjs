import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

import { BenchError } from '../bench/util.mjs'
import { SHOP_DIR } from '../bench/shop/profile.mjs'

export function probeBinary() {
  return path.join(SHOP_DIR, 'server/target/release/ws-probe')
}

export function ensureProbe() {
  const binary = probeBinary()
  if (!fs.existsSync(binary)) {
    throw new BenchError(
      `找不到 ws-probe：${binary}\n请先执行：make ws-e2e-build`,
      3
    )
  }
  return binary
}

export function startProbe(args, { killAfterMs = 70000 } = {}) {
  const binary = ensureProbe()
  const child = spawn(binary, args, { stdio: ['ignore', 'pipe', 'pipe'] })
  let stdout = ''
  let stderr = ''
  child.stdout.on('data', (chunk) => { stdout += chunk })
  child.stderr.on('data', (chunk) => { stderr += chunk })
  const timer = setTimeout(() => {
    try { child.kill('SIGKILL') } catch { /* already gone */ }
  }, killAfterMs)
  timer.unref()

  const done = new Promise((resolve, reject) => {
    child.once('error', (error) => {
      clearTimeout(timer)
      reject(new BenchError(`ws-probe 启动失败：${error.message}`, 3))
    })
    child.once('close', (code, signal) => {
      clearTimeout(timer)
      const report = parseReport(stdout)
      if (!report) {
        reject(new BenchError(
          `ws-probe 未输出 JSON（code=${code}, signal=${signal}）\n${stderr}`,
          3
        ))
        return
      }
      resolve({ code, signal, report, stdout, stderr })
    })
  })
  return { child, done }
}

export async function runProbe(args, options) {
  return startProbe(args, options).done
}

function parseReport(stdout) {
  const lines = stdout.split('\n').map((line) => line.trim()).filter(Boolean)
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    if (!lines[index].startsWith('{')) continue
    try {
      return JSON.parse(lines[index])
    } catch {
      // keep looking
    }
  }
  return null
}
