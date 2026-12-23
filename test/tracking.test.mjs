// Keeps pages, tracking and ANALYTICS.md in step. Run: npm test
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import config from '../vite.config.js'
import { STEPS } from '../src/js/bookQuestions.js'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const doc = read('ANALYTICS.md')
const pages = Object.values(config.build.rollupOptions.input).map(p => p.split('/').pop())
const tags = (html, name) => html.match(new RegExp(`<${name}\\b[^>]*>`, 'g')) || []
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1]
const documented = key => assert.ok(doc.includes(`\`${key}\``), `${key} is missing from ANALYTICS.md`)

for (const page of pages) {
  const html = read(page)
  const script = html.match(/<script type="module" src="\/(src\/pages\/[^"]+)"/)[1]
  const loads = /import\('\.\.\/js\/visits\.js'\)\.catch/.test(read(script))

  if (page === 'hearth-login.html') {
    test('hearth-login.html is not tracked', () => assert.equal(loads, false))
    continue
  }

  test(`${page}: loads the tracker`, () => assert.ok(loads))

  // privacy.html gets its names from src/pages/privacy.js, so the policy text stays free of markup.
  if (page === 'privacy.html') {
    test('privacy.html: names are documented', () => {
      for (const [, name] of read(script).matchAll(/'(?:section|track)', '([^']+)'/g)) documented(name)
    })
    continue
  }

  test(`${page}: every section has a documented key`, () => {
    const all = ['section', 'header', 'footer'].flatMap(name => tags(html, name))
    for (const tag of all) assert.ok(attr(tag, 'data-section') || attr(tag, 'id'), `no key: ${tag}`)
    for (const tag of html.match(/<\w+[^>]*\sdata-section="[^>]*>/g)) documented(attr(tag, 'data-section'))
    for (const tag of tags(html, 'section')) documented(attr(tag, 'data-section') || attr(tag, 'id'))
  })

  test(`${page}: every booking link has its own book-* label`, () => {
    const labels = tags(html, 'a').filter(t => /neetocal\.com|href="\/book["#?]/.test(t)).map(t => attr(t, 'data-track'))
    for (const label of labels) assert.match(String(label), /^book-/)
    assert.equal(new Set(labels).size, labels.length)
  })

  test(`${page}: buttons and links in the page body have documented labels`, () => {
    const main = html.slice(html.indexOf('<main'), html.search(/<footer\b/))
    for (const tag of [...tags(html, 'button'), ...tags(main, 'a')]) assert.ok(attr(tag, 'data-track'), `no data-track: ${tag}`)
    for (const [, label] of html.matchAll(/\sdata-track="([^"]*)"/g)) documented(label)
  })
}

test('/book: every step and label drawn by its script is documented', () => {
  for (const { key } of STEPS) documented(key)
  for (const [, label] of read('src/pages/book.js').matchAll(/'((?:form|ending|consent)-[a-z-]+)'/g)) documented(label)
})
