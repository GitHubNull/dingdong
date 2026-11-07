import { readFileSync } from 'fs'
import { resolve } from 'path'
import type { Plugin } from 'vite'

const configPath = resolve(__dirname, '../backend/target/dingdong-web-debug.json')

export function webDebugBootstrap(): Plugin {
  return {
    name: 'dingdong-web-debug-bootstrap',
    configureServer(server) {
      server.middlewares.use('/__dingdong_debug__/config', (request, response) => {
        response.setHeader('Cache-Control', 'no-store')
        response.setHeader('Content-Type', 'application/json; charset=utf-8')
        if (request.method !== 'GET') {
          response.statusCode = 405
          response.end(JSON.stringify({ error: 'method not allowed' }))
          return
        }
        try {
          const config = JSON.parse(readFileSync(configPath, 'utf8'))
          if (typeof config.token !== 'string' || !Number.isInteger(config.port)) {
            throw new Error('invalid bootstrap config')
          }
          response.statusCode = 200
          response.end(JSON.stringify({ token: config.token, port: config.port }))
        } catch {
          response.statusCode = 503
          response.end(JSON.stringify({ error: 'web debug backend is not ready' }))
        }
      })
    }
  }
}
