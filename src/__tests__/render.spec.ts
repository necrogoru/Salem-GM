import { describe, expect, it } from 'vitest'
import { injectPage } from '../../prerender'
import { renderPages } from '@/render'
import { MESSAGES, pathForLocale, SUPPORTED_LOCALES } from '@/locales'

const parser = new DOMParser()

function text(element: Element | null | undefined): string {
  return element?.textContent.trim().replace(/\s+/g, ' ') ?? ''
}

describe('prerendered lobby pages', () => {
  it('emits each localized lobby with its loading label and information', async () => {
    const pages = await renderPages()

    expect(pages.map((page) => [page.locale, page.path])).toEqual(
      SUPPORTED_LOCALES.map((locale) => [locale, pathForLocale(locale)])
    )

    for (const page of pages) {
      const messages = MESSAGES[page.locale]
      expect(page.loadingLabel).toBe(messages.common.loading)

      const doc = parser.parseFromString(`<div id="app">${page.html}</div>`, 'text/html')
      const app = doc.body.querySelector('#app')
      expect(app?.querySelector('form')).not.toBeNull()
      expect(text(app?.querySelector('main h1'))).toBe(messages.app.title)

      const details = app?.querySelector('details')
      expect(details).not.toBeNull()
      expect(details?.hasAttribute('open')).toBe(false)
      expect(text(details?.querySelector('summary'))).toBe(messages.lobby.information.title)
      expect(text(details?.querySelector('p'))).toBe(messages.app.description)
      expect(Array.from(details?.querySelectorAll('ul > li') ?? [], text)).toEqual(
        messages.lobby.information.features
      )
      expect(Array.from(details?.querySelectorAll('dt') ?? [], text)).toEqual(
        messages.lobby.information.faqs.map((item) => item.question)
      )
      expect(Array.from(details?.querySelectorAll('dd') ?? [], text)).toEqual(
        messages.lobby.information.faqs.map((item) => item.answer)
      )

      for (const other of SUPPORTED_LOCALES.filter((locale) => locale !== page.locale)) {
        expect(page.html).not.toContain(MESSAGES[other].lobby.registrationTitle)
      }
    }
  })

  it('is repeatable without cross-language leakage', async () => {
    const first = await renderPages()
    const second = await renderPages()

    expect(second.map((page) => page.html)).toEqual(first.map((page) => page.html))
  })
})

describe('prerender page injection', () => {
  it('injects emitted markup and localized loading label without changing the head', async () => {
    const template =
      '<!DOCTYPE html><html lang="es"><head><title>Salem 1692 · Narrador</title></head>' +
      '<body><div id="app"><!--app-html--></div>' +
      '<div class="sal-loading"><p><!--app-loading--></p></div></body></html>'
    const page = (await renderPages()).find((item) => item.locale === 'es')
    if (!page) throw new Error('Missing rendered Spanish page')

    const html = injectPage(template, page)

    expect(html).toContain('<title>Salem 1692 · Narrador</title>')
    expect(html).toContain(MESSAGES.es.common.loading)
    expect(html).toContain(MESSAGES.es.lobby.registrationTitle)
    expect(html).not.toContain('<!--app-html-->')
    expect(html).not.toContain('<!--app-loading-->')
    expect(html).not.toContain(MESSAGES.en.lobby.registrationTitle)
  })

  it('escapes the loading label and keeps replacement characters in markup intact', () => {
    const html = injectPage(
      '<div id="app"><!--app-html--></div><p><!--app-loading--></p>',
      {
        locale: 'en',
        path: '/',
        html: '<main>$& ok</main>',
        loadingLabel: 'Loading <Salem> & co'
      }
    )

    expect(html).toContain('<main>$& ok</main>')
    expect(html).toContain('Loading &lt;Salem&gt; &amp; co')
  })
})
