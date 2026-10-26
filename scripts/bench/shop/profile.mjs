import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url))
export const REPO_ROOT = path.resolve(MODULE_DIR, '../../..')
export const SHOP_DIR = path.join(REPO_ROOT, 'tools/perf-shop')
export const SHOP_BINARY = path.join(SHOP_DIR, 'server/target/release/dingdong-perf-shop')
export const SHOP_DIST = path.join(SHOP_DIR, 'frontend/dist')
export const SHOP_CA_PATH = path.join(SHOP_DIR, 'runtime/certs/shop-ca.crt')

export const PROFILES = [
  { id: 'http', scheme: 'http', upstreamCa: null },
  { id: 'https', scheme: 'https', upstreamCa: SHOP_CA_PATH }
]

export const DEFAULT_THRESHOLDS = {
  errorRateMax: 0.005,
  captureRateMin: 0.995,
  tlsOverheadFactor: 1.5,
  rpsRatio: 0.8,
  p99Ratio: 1.2
}

const THRESHOLDS_PATH = path.join(MODULE_DIR, 'thresholds.json')

export function loadThresholds() {
  if (!fs.existsSync(THRESHOLDS_PATH)) return null
  try {
    return JSON.parse(fs.readFileSync(THRESHOLDS_PATH, 'utf8'))
  } catch {
    return null
  }
}

export function saveThresholds(thresholds) {
  fs.writeFileSync(THRESHOLDS_PATH, `${JSON.stringify(thresholds, null, 2)}\n`)
}

export function buildThresholdsFromMedians(medians, base = DEFAULT_THRESHOLDS) {
  const profiles = {}
  for (const [id, values] of Object.entries(medians)) {
    profiles[id] = {
      minRps: round(values.successRps * base.rpsRatio),
      p99MaxMs: round(values.p99 * base.p99Ratio)
    }
  }
  return {
    ...base,
    recordedAt: new Date().toISOString(),
    profiles
  }
}

function round(value) {
  return Math.round(value * 100) / 100
}
