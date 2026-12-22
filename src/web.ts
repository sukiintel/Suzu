import { createServer } from 'node:http'
import { dashboard } from './dashboard.ts'
import type { Store } from './database.ts'

export function localPanel(store: Store, g: string) {
  return createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Frame-Options', 'DENY')
    if (
      !/^127\.0\.0\.1:\d+$/.test(req.headers.host ?? '') ||
      req.method !== 'GET' ||
      req.url !== '/'
    ) {
      res.writeHead(404).end()
      return
    }
    try {
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.end(dashboard(store, g))
    } catch {
      res.writeHead(503).end()
    }
  })
}
