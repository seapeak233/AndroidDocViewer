import { getDocument, TextLayer, PasswordResponses, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.min.mjs'
import { pageList } from './pages.js'
import { startWorker } from './worker.js'
import { content, install, requestPassword, showText } from './viewer.js'

class LocalAssets {
  async fetch({ filename }) {
    const response = await fetch('pdf/' + encodeURIComponent(filename))
    if (!response.ok) throw new Error('Missing PDF asset')
    return new Uint8Array(await response.arrayBuffer())
  }
}

// 文字层与画布共用页面坐标。按原始尺寸排版，横竖屏切换只需调整缩放。
function fitText(host) {
  const layer = host.querySelector('.pdf-text')
  if (!layer) return
  const angle = Number(layer.dataset.mainRotation)
  const width = parseFloat(angle % 180 ? layer.style.height : layer.style.width)
  const x = angle === 90 || angle === 180 ? host.clientWidth : 0
  const y = angle === 180 || angle === 270 ? host.clientHeight : 0
  layer.style.transform = 'translate(' + x + 'px,' + y + 'px) rotate(' + angle + 'deg) scale(' + host.clientWidth / width + ')'
}

async function selectableText(page, host, observer) {
  const viewport = page.getViewport({ scale: 1 })
  const container = document.createElement('div')
  container.className = 'pdf-text'
  const layer = new TextLayer({ container, viewport, textContentSource: page.streamTextContent() })
  await layer.render()
  if (!container.childElementCount) return
  container.style.width = viewport.rawDims.pageWidth + 'px'
  container.style.height = viewport.rawDims.pageHeight + 'px'
  host.append(container)
  fitText(host)
  observer.observe(host)
}

install(async bytes => {
  const observer = new ResizeObserver(entries => entries.forEach(entry => fitText(entry.target)))
  GlobalWorkerOptions.workerPort = await startWorker()
  const task = getDocument({
    data: bytes, BinaryDataFactory: LocalAssets, useWorkerFetch: false,
    // WebView 113 在合成 Worker 传回的位图时可能清空同页已绘制的文字。
    isOffscreenCanvasSupported: false, isImageDecoderSupported: false,
    // 普通标准字体使用系统替代，离线包只需提供 Symbol 和 ZapfDingbats。
    useSystemFonts: true, isEvalSupported: false, enableXfa: false, cMapPacked: true
  })
  task.onPassword = (update, reason) => {
    requestPassword(reason === PasswordResponses.INCORRECT_PASSWORD).then(update, update)
  }
  const pdf = await task.promise
  const first = (await pdf.getPage(1)).getViewport({ scale: 1 })
  return pageList(pdf.numPages, first.width / first.height, async (host, number) => {
    const canvas = document.createElement('canvas')
    const page = await pdf.getPage(number)
    const { width, height } = page.getViewport({ scale: 1 })
    // 跳转到远处时，上方占位页可能刚取得实际纸张尺寸。保持正在阅读的页面位置。
    const ratio = width / height
    if (Math.abs(parseFloat(host.style.aspectRatio) - ratio) > 0.00001) {
      const before = host.getBoundingClientRect()
      const above = before.bottom <= content.getBoundingClientRect().top
      const top = content.scrollTop
      host.style.aspectRatio = String(ratio)
      if (above) content.scrollTop = top + host.getBoundingClientRect().height - before.height
    }
    const target = Math.max(1200, content.clientWidth * devicePixelRatio)
    const scale = Math.min(target / width, Math.sqrt(6000000 / (width * height)), 8192 / Math.max(width, height))
    const viewport = page.getViewport({ scale })
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)
    try {
      await page.render({ canvas, viewport }).promise
      host.replaceChildren(canvas)
      // 损坏的文字层不影响已绘制的页面，纯扫描页没有可选正文。
      await selectableText(page, host, observer).catch(() => {})
    } catch (error) {
      const { items } = await page.getTextContent()
      const text = items.map(item => (item.str || '') + (item.hasEOL ? '\n' : '')).join('').trim()
      if (!text) throw error
      showText(text, number, host)
    } finally {
      page.cleanup()
    }
  })
})
