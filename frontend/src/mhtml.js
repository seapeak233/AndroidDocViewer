import { content } from './viewer.js'
import { wordPages } from './pages.js'

const allowed = new Set(('p div span br hr h1 h2 h3 h4 h5 h6 ol ul li strong b em i u s sub sup ' +
  'pre code blockquote table thead tbody tfoot tr td th a img').split(' '))

// 只从惰性模板复制正文结构，原始节点、样式和资源地址都不挂载到页面。
export function showArchive({ html, images }) {
  const template = document.createElement('template')
  template.innerHTML = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html)?.[1] ?? html
  const urls = new Map()
  function copy(source, parent) {
    for (const node of source.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        parent.append(node.data)
        continue
      }
      const tag = node.localName
      if (!allowed.has(tag)) continue
      const element = document.createElement(tag)
      if (tag === 'img') {
        const blob = images.get(node.getAttribute('src'))
        if (!blob) {
          parent.append(node.getAttribute('alt') || '')
          continue
        }
        if (!urls.has(blob)) urls.set(blob, URL.createObjectURL(blob))
        element.src = urls.get(blob)
        element.loading = 'lazy'
      } else if (tag === 'a' && /^https?:\/\//i.test(node.getAttribute('href'))) {
        element.setAttribute('href', node.getAttribute('href'))
      } else if (tag === 'td' || tag === 'th') {
        element.colSpan = node.colSpan
        element.rowSpan = node.rowSpan
      }
      copy(node, element)
      parent.append(element)
    }
  }
  const article = document.createElement('article')
  article.className = 'archive'
  copy(template.content, article)
  if (!article.textContent.trim() && !article.querySelector('img')) throw new Error('Empty archive')
  content.replaceChildren(article)
  return wordPages([article])
}
