import { RTFJS, EMFJS, WMFJS } from 'rtf.js/src/index.ts'
import { content, install } from './viewer.js'
import { applyReaderStyle } from './reader-style.js'

for (const api of [RTFJS, EMFJS, WMFJS]) api.loggingEnabled(false)

install(async (bytes, options = {}) => {
  const bom = bytes[0] === 239 && bytes[1] === 187 && bytes[2] === 191
  const data = bom ? bytes.slice(3) : bytes
  if (!/^\{\\rtf\d/.test(new TextDecoder().decode(data.subarray(0, 8)))) {
    throw new Error('Invalid RTF document')
  }
  const doc = new RTFJS.Document(data.buffer, {
    // 不提供 onImport，禁止文档从外部加载图片或文件。
    onHyperlink(_, link) {
      const url = link.url().trim()
      const element = document.createElement(/^https?:\/\//i.test(url) ? 'a' : 'span')
      if (element.tagName === 'A') element.setAttribute('href', url)
      return { element, content: element }
    },
    onPicture(legacy, create) {
      return legacy ? null : create()
    }
  })
  const blocks = await doc.render()
  const fragment = document.createDocumentFragment()
  for (const block of blocks) fragment.append(block)
  if (!fragment.textContent.trim() && !fragment.querySelector('img,svg')) throw new Error('Empty RTF')
  // 原文用磅指定字级。转为相对字号，保留标题比例并跟随正文字号。
  for (const span of fragment.querySelectorAll('span')) {
    const points = parseFloat(span.style.fontSize)
    if (points > 0) span.style.fontSize = Math.min(4, Math.max(.5, points / 12)) + 'em'
    if (options.color && span.style.color === 'rgb(0, 0, 0)' && !span.style.backgroundColor) {
      span.style.color = ''
    }
  }
  const fontSize = options.fontSize ?? 16
  content.className = 'reader rtf'
  applyReaderStyle({ ...options, fontSize })
  content.replaceChildren(fragment)
  return { fontSize }
})
