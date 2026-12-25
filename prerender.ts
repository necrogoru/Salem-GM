import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

interface RenderedPage {
  locale: string
  path: string
  html: string
  loadingLabel: string
}

interface ServerRenderModule {
  renderPages: () => Promise<RenderedPage[]>
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function injectPage(template: string, page: RenderedPage): string {
  return template
    .replace('<!--app-html-->', () => page.html)
    .replace('<!--app-loading-->', () => escapeHtml(page.loadingLabel))
}

async function main(): Promise<void> {
  const root = path.dirname(fileURLToPath(import.meta.url))
  const serverEntry = path.join(root, 'dist-ssr', 'entry-server.js')
  const { renderPages } = (await import(pathToFileURL(serverEntry).href)) as ServerRenderModule
  const pages = await renderPages()

  for (const page of pages) {
    const directory = page.path.replace(/^\/|\/$/g, '')
    const file = path.join(root, 'dist', directory, 'index.html')
    const template = await readFile(file, 'utf8')
    await writeFile(file, injectPage(template, page))
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  await main()
}
