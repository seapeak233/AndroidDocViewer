import { parseAsync, renderDocument } from 'docx-preview'
import { mountWordChunk, pageList, wordPages } from './pages.js'
import JSZip from 'jszip'
import { content, install, showText } from './viewer.js'

// docx-preview 将自动行距转换为无单位倍数（如 60/240 = 0.25）。
// 浏览器没有 Word 的行网格约束，过小的倍数会让相邻行重叠。
function normalizeLineSpacing(wrapper) {
  function adjust(style) {
    const height = style?.lineHeight
    // 带单位的固定值和 calc() 不参与倍数比较。
    if (height && Number(height) < 1) style.lineHeight = '1.5'
  }
  for (const sheet of content.querySelectorAll('style')) {
    for (const rule of sheet.sheet?.cssRules ?? []) adjust(rule.style)
  }
  for (const paragraph of wrapper.querySelectorAll('p[style]')) {
    if (paragraph.style.lineHeight && paragraph.textContent.trim()) adjust(paragraph.style)
  }
}

// 保留公式层级。单纯拼接 m:t 会把分数 1/2 错显示为 12。
function readText(node) {
  const children = [...node.children]
  const part = name => readText(children.find(child => child.localName === name) || { children: [] })
  switch (node.localName) {
    case 't': return node.textContent
    case 'tab': return '\t'
    case 'br': case 'cr': return '\n'
    case 'del': case 'moveFrom': return ''
    case 'f': return '(' + part('num') + ')/(' + part('den') + ')'
    case 'sSup': return part('e') + '^(' + part('sup') + ')'
    case 'sSub': return part('e') + '_(' + part('sub') + ')'
    case 'rad': {
      const degree = part('deg')
      const index = /^\d+$/.test(degree)
        ? [...degree].map(n => '⁰¹²³⁴⁵⁶⁷⁸⁹'[n]).join('')
        : '[' + degree + ']'
      const root = degree === '3' ? '∛' : degree === '4' ? '∜' : degree && degree !== '2' ? index + '√' : '√'
      return root + '(' + part('e') + ')'
    }
    default: return children.map(readText).join('') + (node.localName === 'p' ? '\n' : '')
  }
}

async function bodyText(bytes) {
  const zip = await JSZip.loadAsync(bytes)
  const xml = await zip.file('word/document.xml')?.async('string')
  if (!xml || /<!DOCTYPE/i.test(xml)) return ''
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const body = doc.getElementsByTagNameNS('*', 'body')[0]
  return body && !doc.querySelector('parsererror') ? readText(body).trim() : ''
}

// 大文件先解析文档模型，视口附近才创建正文 DOM。每次克隆当前分片，
// 防止 docx-preview 在处理显式分页符时改写原始段落，导致再次滚回时丢字。
async function longDocument(doc, options) {
  const body = doc.documentPart.body
  const children = body.children
  const stride = 32
  let styled = false
  function fit(host) {
    for (const section of host.querySelectorAll(':scope > section.docx')) {
      if (section.offsetWidth) section.style.zoom = host.clientWidth / section.offsetWidth
    }
  }
  new ResizeObserver(() => {
    content.querySelectorAll('.page-card.docx-wrapper:not(:empty)').forEach(fit)
  }).observe(content)
  return pageList(Math.ceil(children.length / stride), 1 / 1.414, async (host, number) => {
    const start = (number - 1) * stride
    doc.documentPart.body = { ...body, children: structuredClone(children.slice(start, start + stride)) }
    const nodes = await renderDocument(doc, {
      ...options, useBase64URL: true, ignoreFonts: styled,
      renderEndnotes: start + stride >= children.length
    })
    if (!styled) {
      content.prepend(...nodes.filter(node => node.nodeName === 'STYLE'))
      styled = true
    }
    const wrapper = nodes.find(node => node.classList?.contains('docx-wrapper'))
    mountWordChunk(host, () => {
      host.classList.add('docx-wrapper')
      host.replaceChildren(...wrapper.children)
      normalizeLineSpacing(host)
      fit(host)
    })
  })
}

install(async bytes => {
  try {
    const options = {
      ignoreLastRenderedPageBreak: false, renderAltChunks: false, renderComments: false, renderChanges: false
    }
    const doc = await parseAsync(bytes, options)
    if (doc.documentPart.body.children.length > 256) return await longDocument(doc, options)
    content.replaceChildren(...await renderDocument(doc, options))
    const wrapper = content.querySelector('.docx-wrapper')
    normalizeLineSpacing(wrapper)
    const pages = [...wrapper.querySelectorAll('section.docx')]
    return await wordPages(pages)
  } catch (error) {
    const text = await bodyText(bytes).catch(() => '')
    if (!text) throw error
    showText(text)
    return { fallback: 'text' }
  }
})
