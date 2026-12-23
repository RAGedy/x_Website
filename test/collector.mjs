// Serves the built site (dist/) the way Vercel does, with a stand-in for Mello's /collect
// that prints every event. Run: npm run build && npm run test:collector
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = fileURLToPath(new URL('../dist', import.meta.url))
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.webm': 'video/webm', '.ico': 'image/x-icon' }

export function serve({ port = 4180, onBatch = () => {}, status = () => 204 } = {}) {
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    if (path === '/e') {
      let body = ''
      for await (const chunk of req) body += chunk
      onBatch(JSON.parse(body), req)
      const code = await status()
      if (code === 204 && !/(^|; )ev=/.test(req.headers.cookie || '')) {
        res.setHeader('Set-Cookie', `ev=${crypto.randomUUID()}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${395 * 86400}`)
      }
      return res.writeHead(code).end()
    }
    const file = path === '/' ? '/index.html' : extname(path) ? path : `${path}.html`
    try {
      const data = await readFile(join(dist, normalize(file)))
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }).end(data)
    } catch {
      res.writeHead(404).end('Not found')
    }
  })
  return new Promise(done => server.listen(port, () => done(server)))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await serve({
    onBatch: ({ pid, gpc, events }) => {
      for (const e of events) console.log(pid.slice(0, 8), gpc ? 'gpc' : '   ', e.type, JSON.stringify(e.props))
    },
  })
  console.log('http://localhost:4180')
}
