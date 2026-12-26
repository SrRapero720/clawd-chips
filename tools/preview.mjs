// SERVES tools/preview.html, WHERE EVERY STATE OF THE BOARD CAN BE PLAYED BY HAND
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const PORT = Number(process.env.PORT ?? 4_173)
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' }

createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost')
  const file = normalize(join(ROOT, pathname === '/' ? 'tools/preview.html' : decodeURIComponent(pathname)))
  try {
    if (!file.startsWith(ROOT)) throw new Error('outside the project')
    const body = await readFile(file)
    response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body)
  } catch {
    response.writeHead(404).end()
  }
}).listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${PORT}`))
