import { readFile } from 'node:fs/promises'
import path from 'node:path'

// Vite emits the gallery as static HTML. Serve a copy from Next at the root
// because Figma Cloud serves the public assets separately from the server.
export const dynamic = 'force-static'

export async function GET() {
  const html = await readFile(path.join(process.cwd(), 'public/index.html'), 'utf8')
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
}
