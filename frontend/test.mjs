import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { chromium } from 'playwright-core'
import * as XLSX from 'xlsx'

const assets = '../docviewer/src/main/assets/docviewer/'
const samples = '../app/src/main/assets/'
const browser = await chromium.launch({ executablePath: process.env.CHROME_EXECUTABLE })
const origin = 'https://docviewer.invalid/'
async function check(engine, file, selector, verify = async () => {}) {
  const page = await browser.newPage({ locale: "en-US", viewport: { width: 390, height: 720 } })
  page.setDefaultTimeout(10000)
  const external = []
  page.on('pageerror', console.error)
  page.on('console', message => { if (message.type() === 'error') console.error(message.text()) })
  await page.route('**/*', route => {
    const url = route.request().url()
    if (!url.startsWith(origin)) {
      external.push(url)
      return route.abort()
    }
    const path = url.slice(origin.length)
    if (path === 'shell.html') return route.fulfill({ path: assets + path })
    if (path === 'document') return route.fulfill({ body: typeof file === 'string' ? readFileSync(samples + file) : file })
    if (path === 'viewer.js' || path === 'office.js') {
      const name = path === 'viewer.js' ? engine : 'office'
      return route.fulfill({ body: gunzipSync(readFileSync(assets + name + '.js.gz')), contentType: 'text/javascript' })
    }
    if (/^pdf\/[\w.-]+$/.test(path)) {
      const body = path.endsWith('wasm') ? gunzipSync(readFileSync(assets + path + '.gz')) : readFileSync(assets + path)
      return route.fulfill({ body })
    }
    return route.abort()
  })
  try {
    await page.goto(origin + 'shell.html')
    if (typeof file === 'string' && file.startsWith('protected')) {
      for (const password of ['wrong', 'demo123']) {
        await page.fill('#secret', password)
        await page.click('[value=open]')
      }
    }
    await page.waitForSelector(selector)
    if (!selector.startsWith('#status')) await page.waitForSelector('#status', { state: 'hidden' })
    await verify(page)
    assert.deepEqual(external, [])
    assert.equal(page.url(), origin + 'shell.html')
    console.log('OK', engine, typeof file === 'string' ? file : selector)
  } catch (error) {
    console.error(engine, file.toString().slice(0, 40), await page.locator('#status').textContent())
    throw error
  } finally {
    await page.close()
  }
}

try {
  for (const [engine, file, selector] of [
    ['pdf', 'sample.pdf', 'canvas'], ['pdf', 'symbols.pdf', '.pdf-text span'],
    ['doc', 'sample.doc', '.msdoc-root'], ['docx', 'sample2.docx', 'section.docx'],
    ['ppt', 'sample.ppt', 'svg'], ['pptx', 'sample4.pptx', '.page-card > div'],
    ['excel', 'sample3.xls', 'td'], ['excel', 'sample.xlsx', 'td'],
    ['rtf', 'sample.rtf', '.rtf span'], ['markdown', 'sample.md', '.article'],
    ['text', 'sample.txt', '.text section'], ['pdf', 'protected.pdf', 'canvas'],
    ['docx', 'protected.docx', 'section.docx'], ['pptx', 'protected.pptx', '.page-card > div'],
    ['excel', 'protected.xlsx', 'td']
  ]) await check(engine, file, selector)

  const book = XLSX.utils.book_new()
  for (const name of ['One', 'Two']) XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([[name]]), name)
  await check('excel', XLSX.write(book, { type: 'buffer' }), 'td', async page => {
    await page.selectOption('select', { index: 1 })
    await page.waitForSelector('td:text("Two")')
  })
  await check('text', Buffer.from('文😀'.repeat(60000) + 'END'), '#page', async page => {
    await page.click('button:text("A+")')
    assert.equal(await page.locator('#content').evaluate(e => e.style.fontSize), '18px')
    await page.fill('#page', '11')
    await page.press('#page', 'Enter')
    await page.waitForSelector('section:text("END")')
    assert(await page.locator('section:not(:empty)').count() <= 3)
    assert(!(await page.locator('#content').textContent()).includes('�'))
  })
  for (const bytes of [Buffer.from([0xd6, 0xd0, 0xce, 0xc4]), Buffer.from('\ufeff中文', 'utf16le')]) {
    await check('text', bytes, 'section:text("中文")')
  }
  await check('markdown', Buffer.from('# Heading\n<script>bad()</script>\n![alt](https://example.org/i.png) [link](https://example.org)'), 'h1', async page => {
    assert.equal(await page.locator('#content script,img').count(), 0)
    await page.click('a')
  })
  await check('rtf', Buffer.from('invalid'), '#status:text("Cannot preview")')
} finally {
  await browser.close()
}
