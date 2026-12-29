import { selected } from './selection.js'
import { controls, content, emit, fail, nextFrame } from './viewer.js'

function card() {
  const node = document.createElement('div')
  node.className = 'page-card'
  return node
}

// 按可视区上部的阅读位置跟踪页码。程序跳转时保留目标页，直到用户再次滚动。
export function track(pages, onChange) {
  let current = 0
  let requestedTop = -1
  let scheduled = false
  const update = number => {
    if (current === number) return
    current = number
    onChange?.(current - 1)
    emit('pageChanged', { page: current, pageCount: pages.length })
  }
  function locate() {
    scheduled = false
    const top = content.scrollTop
    if (Math.abs(top - requestedTop) < 1) return
    requestedTop = -1
    if (top <= 1) return update(1)
    if (top + content.clientHeight >= content.scrollHeight - 1) return update(pages.length)
    const y = content.getBoundingClientRect().top + content.clientHeight * 0.32
    let lo = 0, hi = pages.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (pages[mid].getBoundingClientRect().bottom < y) lo = mid + 1
      else hi = mid
    }
    update(lo + 1)
  }
  content.addEventListener('scroll', () => {
    if (scheduled) return
    scheduled = true
    requestAnimationFrame(locate)
  }, { passive: true })
  controls.goToPage = number => {
    if (!Number.isInteger(number) || number < 1 || number > pages.length) return false
    const page = pages[number - 1]
    content.scrollTop += page.getBoundingClientRect().top - content.getBoundingClientRect().top - 7
    requestedTop = content.scrollTop
    update(number)
    return true
  }
  update(1)
  return { pageCount: pages.length }
}

// 未写入分页符的长正文按段落或表格边界估算分页。保留跨栏、脚注和复杂分节的原始布局。
function measureFlow(section) {
  const legacy = section.classList.contains('msdoc-root')
  const article = legacy ? section : section.querySelector(':scope > article:only-child')
  if (!article || article.style.columnCount || article.children.length < 2) return null
  const style = getComputedStyle(section)
  const pageHeight = legacy ? section.clientWidth * 1.414 : parseFloat(style.minHeight)
  if (!pageHeight || section.offsetHeight <= pageHeight + 1) return null
  const capacity = pageHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)
  if (capacity < 100) return null
  const groups = []
  let start = -Infinity
  for (const block of article.children) {
    const bounds = block.getBoundingClientRect()
    if (bounds.bottom - start > capacity && bounds.top > start) {
      groups.push([])
      start = bounds.top
    }
    groups.at(-1).push(block)
  }
  return groups.length > 1 ? { article, groups } : null
}

function splitFlow(section, plan) {
  if (!plan) return [section]
  const { article, groups } = plan
  const result = [section]
  const fragment = document.createDocumentFragment()
  for (const group of groups.slice(1)) {
    const next = section.cloneNode(false)
    const target = article === section ? next : article.cloneNode(false)
    if (target !== next) next.append(target)
    for (const block of group) target.append(block)
    fragment.append(next)
    result.push(next)
  }
  section.after(fragment)
  return result
}

// 已由 Word 解析器生成的页面各自缩放，横向和纵向纸张可以混排。
export async function wordPages(nodes) {
  if (!nodes.length) throw new Error('No previewable pages')
  content.className = 'pages'
  const plans = nodes.map(measureFlow)
  nodes = nodes.flatMap((node, index) => splitFlow(node, plans[index]))
  const sizes = nodes.map(node => node.offsetWidth)
  const pages = nodes.map(node => {
    const host = card()
    node.replaceWith(host)
    host.append(node)
    return host
  })
  const fit = () => {
    const available = pages[0].clientWidth
    nodes.forEach((node, i) => {
      if (sizes[i] && node.style.width) node.style.zoom = available / sizes[i]
    })
  }
  fit()
  new ResizeObserver(fit).observe(content)
  // 已测量的 Word 页面在离屏时保留尺寸，避免滚动和缩放反复排版全文。
  if (pages.length > 8) {
    for (let i = 0; i < pages.length; i += 64) {
      const batch = pages.slice(i, i + 64)
      const heights = batch.map(page => page.offsetHeight)
      batch.forEach((page, j) => {
        page.style.contentVisibility = 'auto'
        page.style.containIntrinsicHeight = 'auto ' + heights[j] + 'px'
      })
      await nextFrame()
    }
  }
  return track(pages)
}

// Word 分片的实际高度取决于排版。回收时通过宽高比占位。
export function mountWordChunk(host, mount) {
  const before = host.getBoundingClientRect()
  const top = content.scrollTop
  host.classList.add('word-chunk')
  mount()
  if (host.offsetHeight) host.style.aspectRatio = String(host.clientWidth / host.offsetHeight)
  if (before.bottom <= content.getBoundingClientRect().top) {
    content.scrollTop = top + host.getBoundingClientRect().height - before.height
  }
}

// 只保留视口及其上下邻域中的画布、幻灯片或 Word 分片。
export async function pageList(count, ratio, draw) {
  if (!count) throw new Error('No previewable pages')
  content.className = 'pages'
  const pages = []
  const fragment = document.createDocumentFragment()
  for (let i = 0; i < count; i++) {
    const host = card()
    host.style.aspectRatio = String(ratio)
    host.dataset.page = String(i + 1)
    pages.push(host)
    fragment.append(host)
    if (i % 400 === 399) await nextFrame()
  }
  content.replaceChildren(fragment)
  await draw(pages[0], 1)
  const loaded = new Set([pages[0]])
  const wanted = new Set()
  let running = false
  function release(host) {
    if (selected(host) || !loaded.delete(host)) return
    const canvas = host.querySelector('canvas')
    if (canvas) canvas.width = canvas.height = 0
    host.replaceChildren()
  }
  async function pump() {
    if (running) return
    running = true
    try {
      while (true) {
        const host = [...wanted].find(node => !loaded.has(node))
        if (!host) break
        await nextFrame()
        if (!wanted.has(host)) continue
        await draw(host, Number(host.dataset.page))
        loaded.add(host)
        if (!wanted.has(host)) release(host)
      }
    } catch (error) {
      fail(error)
    } finally {
      running = false
    }
  }
  document.addEventListener('selectionchange', () => {
    if (getSelection().isCollapsed) {
      for (const host of loaded) if (!wanted.has(host)) release(host)
    }
  })
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) wanted.add(target)
      else {
        wanted.delete(target)
        release(target)
      }
    }
    pump()
  }, { root: content, rootMargin: '420px 0px' })
  pages.forEach(host => observer.observe(host))
  return track(pages)
}
