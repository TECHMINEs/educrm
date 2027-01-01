import { existsSync, readFileSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { serve } from '@hono/node-server'
import { letterbox, MemoryBox } from './app.ts'

/** The letterbox on this computer, to try the whole way in: OFFICE_KEY=… OFFICE_SIGN=… npm run letterbox */
const { OFFICE_KEY = '', OFFICE_SIGN = '', PORT = '4700' } = process.env
if (!OFFICE_KEY || !OFFICE_SIGN) {
  console.log('Get the two keys first: npm run practice -- --letterbox-keys')
  process.exit(1)
}
const box = new MemoryBox(),
  web = resolve('dist-letterbox'),
  types: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.woff2': 'font/woff2',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.webmanifest': 'application/manifest+json',
  }
serve(
  {
    port: Number(PORT),
    hostname: '127.0.0.1',
    fetch: (request) => {
      const path = new URL(request.url).pathname,
        file = join(web, path === '/' ? 'index.html' : path)
      if (request.method === 'GET' && file.startsWith(web) && extname(file) && existsSync(file))
        return new Response(readFileSync(file), {
          headers: { 'content-type': types[extname(file)] ?? 'application/octet-stream' },
        })
      return letterbox.fetch(request, {
        box,
        officeKey: OFFICE_KEY,
        officeSign: OFFICE_SIGN,
        verifyToken: 'practice',
        college: process.env.COLLEGE ?? 'Aravalli Institute, Gurgaon',
        contact: 'Neha Kapoor, privacy@aravalli.example',
        courses: ['BBA', 'BCA', 'B.Com', 'B.Tech CSE', 'MBA', 'BA Design'],
      })
    },
  },
  () => console.log(`Letterbox and the student's page: http://localhost:${PORT}`),
)
