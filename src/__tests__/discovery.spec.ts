import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const HOME_URL = 'https://salem-1692-game-master.online/'
const parser = new DOMParser()
const page = parser.parseFromString(readFileSync('index.html', 'utf8'), 'text/html')
const description = page.head.querySelector('meta[name="description"]')?.getAttribute('content')

describe('search discovery', () => {
  it('describes the companion in English before JavaScript runs', () => {
    expect(description).toContain('Salem 1692 Game Master')
    expect(description).toContain('4–12 players')
    expect(description).toContain('guided narration in English, Spanish and German')
  })

  it('shows the description in the mount point until Vue replaces it', () => {
    const copy = page.body.querySelector('#app p')?.textContent.trim().replace(/\s+/g, ' ')
    expect(copy).toBe(description)
  })

  it('describes the same companion in WebApplication structured data', () => {
    const script = page.head.querySelector('script[type="application/ld+json"]')
    expect(JSON.parse(script?.textContent ?? 'null')).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'Salem 1692 Game Master',
      url: HOME_URL,
      description,
      inLanguage: ['en', 'es', 'de']
    })
  })

  it('declares the home page as the only canonical URL', () => {
    const links = page.head.querySelectorAll('link[rel="canonical"]')
    expect(links).toHaveLength(1)
    expect(links[0]?.getAttribute('href')).toBe(HOME_URL)
  })

  it('allows all crawlers and directs them to the sitemap', () => {
    const robots = readFileSync('public/robots.txt', 'utf8')
    expect(robots.trim().split(/\r?\n/).filter(Boolean)).toEqual([
      'User-agent: *',
      'Allow: /',
      `Sitemap: ${HOME_URL}sitemap.xml`
    ])
  })

  it('lists only the canonical home page in the sitemap', () => {
    const xml = readFileSync('public/sitemap.xml', 'utf8')
    const sitemap = parser.parseFromString(xml, 'application/xml')
    expect(sitemap.documentElement.namespaceURI).toBe('http://www.sitemaps.org/schemas/sitemap/0.9')
    const locations = sitemap.querySelectorAll('urlset > url > loc')
    expect(Array.from(locations, (loc) => loc.textContent)).toEqual([HOME_URL])
  })
})
