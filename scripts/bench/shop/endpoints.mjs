import http from 'node:http'
import https from 'node:https'

import { BenchError } from '../util.mjs'

const SEARCH_TERMS = ['星澜', 'Pro', '耳机', '键盘', '包']
const FALLBACK_ASSET = '/images/og-cover.webp'

const cache = { ids: [], images: [], assets: [] }

export function createRng(seed) {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 0x100000000
  }
}

export async function warmCatalog({ scheme, port, timeoutMs }) {
  const products = await fetchJson(scheme, port, '/api/products?page=1&page_size=48', timeoutMs)
  if (!Array.isArray(products.items) || products.items.length === 0) {
    throw new BenchError('靶站 /api/products 返回异常，无法预热端点目录', 3)
  }
  cache.ids = products.items.map((item) => item.id).filter(Boolean)
  cache.images = [...new Set(products.items.map((item) => item.image).filter(Boolean))]
  const home = await fetchText(scheme, port, '/', timeoutMs)
  cache.assets = [...home.toString('utf8').matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((match) => match[1])
  return { productCount: cache.ids.length, imageCount: cache.images.length, assetCount: cache.assets.length }
}

function pick(list, rng) {
  return list[Math.floor(rng() * list.length)]
}

function jsonApiChecks(payload, key) {
  if (payload === null || typeof payload !== 'object') return 'not-an-object'
  if (key === 'items' && !Array.isArray(payload.items)) return 'missing-items'
  if (key === 'product' && !payload.product) return 'missing-product'
  if (key === 'order' && !payload.order?.order_no) return 'missing-order-no'
  return null
}

function parseJson(body) {
  try {
    return JSON.parse(body.toString('utf8'))
  } catch {
    return undefined
  }
}

const orderCustomer = () => ({
  name: 'bench-user',
  email: 'bench@dingdong.local',
  phone: '13800000000',
  province: '测试省',
  city: '测试市',
  district: '测试区',
  address: '基准路 1 号',
  postal_code: '000000',
  note: 'bench order'
})

export const ENDPOINTS = [
  {
    id: 'products-page',
    weight: 25,
    makeRequest: (rng) => ({ method: 'GET', path: `/api/products?page=${1 + Math.floor(rng() * 6)}&page_size=12` }),
    validate: (status, headers, body) => status === 200
      ? jsonApiChecks(parseJson(body), 'items')
      : `status-${status}`
  },
  {
    id: 'product-detail',
    weight: 20,
    makeRequest: (rng) => ({ method: 'GET', path: `/api/products/${encodeURIComponent(pick(cache.ids, rng))}` }),
    validate: (status, headers, body) => status === 200
      ? jsonApiChecks(parseJson(body), 'product')
      : `status-${status}`
  },
  {
    id: 'products-search',
    weight: 15,
    makeRequest: (rng) => ({ method: 'GET', path: `/api/products?q=${encodeURIComponent(pick(SEARCH_TERMS, rng))}&page_size=12` }),
    validate: (status, headers, body) => status === 200
      ? jsonApiChecks(parseJson(body), 'items')
      : `status-${status}`
  },
  {
    id: 'home',
    weight: 8,
    makeRequest: () => ({ method: 'GET', path: '/' }),
    validate: (status, headers, body) => {
      if (status !== 200) return `status-${status}`
      if (!String(headers['content-type'] || '').includes('text/html')) return 'not-html'
      if (!body.toString('utf8').includes('<')) return 'empty-html'
      return null
    }
  },
  {
    id: 'image',
    weight: 20,
    makeRequest: (rng) => ({ method: 'GET', path: pick(cache.images, rng) }),
    validate: (status, headers, body) => {
      if (status !== 200) return `status-${status}`
      if (!String(headers['content-type'] || '').startsWith('image/')) return 'not-image'
      if (body.length < 500) return 'too-small'
      return null
    }
  },
  {
    id: 'asset',
    weight: 8,
    makeRequest: (rng) => ({ method: 'GET', path: cache.assets.length > 0 ? pick(cache.assets, rng) : FALLBACK_ASSET }),
    validate: (status, headers, body) => (status === 200 && body.length > 100 ? null : `status-${status}-size-${body.length}`)
  },
  {
    id: 'order',
    weight: 4,
    makeRequest: (rng) => ({
      method: 'POST',
      path: '/api/orders',
      headers: { 'Content-Type': 'application/json' },
      body: Buffer.from(JSON.stringify({
        items: [{ product_id: pick(cache.ids, rng), quantity: 1 }],
        customer: orderCustomer(),
        payment_method: rng() < 0.5 ? 'cod' : 'mock_card'
      }))
    }),
    validate: (status, headers, body) => status === 201
      ? jsonApiChecks(parseJson(body), 'order')
      : `status-${status}`,
    serialized: true
  }
]

export function pickEndpoint(rng) {
  const total = ENDPOINTS.reduce((sum, endpoint) => sum + endpoint.weight, 0)
  let ticket = rng() * total
  for (const endpoint of ENDPOINTS) {
    ticket -= endpoint.weight
    if (ticket < 0) return endpoint
  }
  return ENDPOINTS[ENDPOINTS.length - 1]
}

export function workloadSummary() {
  return ENDPOINTS.map((endpoint) => ({ id: endpoint.id, weight: endpoint.weight }))
}

function fetchJson(scheme, port, path, timeoutMs) {
  return fetchText(scheme, port, path, timeoutMs).then((body) => {
    const parsed = parseJson(body)
    if (parsed === undefined) throw new BenchError(`靶站响应非 JSON：${path}`, 3)
    return parsed
  })
}

function fetchText(scheme, port, path, timeoutMs) {
  return new Promise((resolve, reject) => {
    const transport = scheme === 'https' ? https : http
    const request = transport.get({
      host: '127.0.0.1',
      port,
      path,
      rejectUnauthorized: false,
      timeout: timeoutMs
    }, (response) => {
      const chunks = []
      response.on('data', (chunk) => chunks.push(chunk))
      response.on('end', () => resolve(Buffer.concat(chunks)))
    })
    request.once('error', reject)
    request.once('timeout', () => request.destroy(new Error(`warmup fetch timeout: ${path}`)))
  })
}
