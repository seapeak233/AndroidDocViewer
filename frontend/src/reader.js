import { selected } from './selection.js'
import { applyReaderStyle } from './reader-style.js'
import { content, fail, install, nextFrame } from './viewer.js'
import { track } from './pages.js'

export function installReader(createWorker) {
  install(async blob => {
    const blocks = await indexText(blob, Boolean(createWorker))
    return render(blocks, createWorker)
  })
}

async function render(blocks, createWorker) {
  const count = blocks.length, fontSize = 16
  const worker = createWorker && await createWorker()
  content.className = worker ? 'reader article' : 'reader text'

  const pages = []
  const fragment = document.createDocumentFragment()
  for (let i = 0; i < count; i++) {
    const host = document.createElement('section')
    host.style.height = '2048px'
    fragment.append(host)
    pages.push(host)
    if (i % 400 === 399) await nextFrame()
  }
  content.replaceChildren(fragment)
  const loaded = new Set()
  let current = 0, running = false

  function resize(index, update) {
    // 视口上方的占位块换成真实排版后，保持当前阅读位置。
    const host = pages[index]
    const above = host.getBoundingClientRect().bottom <= content.getBoundingClientRect().top
    const top = content.scrollTop
    const before = host.offsetHeight
    update(host)
    if (above) content.scrollTop = top + host.offsetHeight - before
  }

  async function draw(index) {
    const text = await blocks[index].text()
    if (Math.abs(current - index) > 1) return
    const html = worker && await worker.call({ text })
    if (Math.abs(current - index) > 1) return
    resize(index, host => {
      host.style.height = ''
      if (worker) host.innerHTML = html
      else host.textContent = text
    })
    loaded.add(index)
  }

  async function pump() {
    if (running) return
    running = true
    try {
      while (true) {
        for (const i of loaded) {
          if (Math.abs(current - i) <= 1 || selected(pages[i])) continue
          resize(i, host => {
            host.style.height = Math.min(4096, host.offsetHeight) + 'px'
            host.replaceChildren()
          })
          loaded.delete(i)
        }
        const index = [current, current + 1, current - 1].find(i => pages[i] && !loaded.has(i))
        if (index === undefined) break
        await nextFrame()
        await draw(index)
      }
    } catch (error) {
      fail(error)
    } finally {
      running = false
    }
  }

  applyReaderStyle({ fontSize }, () => pages[current])
  await draw(0)
  document.addEventListener('selectionchange', () => {
    if (getSelection().isCollapsed && loaded.size > 3) pump()
  })
  track(pages, index => {
    current = index
    pump()
  })
  return { fontSize, pageCount: count }
}

// 流式解码并分块保存，翻页时只为视口附近的 Blob 创建字符串和 DOM。
async function indexText(blob, markdown) {
  const prefix = new Uint8Array(await blob.slice(0, 3).arrayBuffer())
  if (prefix[0] === 255 && prefix[1] === 254) return scan('utf-16le')
  if (prefix[0] === 254 && prefix[1] === 255) return scan('utf-16be')
  try {
    return await scan('utf-8', true)
  } catch (error) {
    if (!(error instanceof TypeError)) throw error
    return scan('gbk')
  }

  async function scan(encoding, fatal = false) {
    const decoder = new TextDecoder(encoding, { fatal })
    const blocks = []
    let pending = '', fence = ''
    const size = 16384
    function push(text) {
      blocks.push(new Blob([fence ? fence + '\n' : '', text]))
      if (!markdown) return
      for (const [, mark, suffix] of text.matchAll(/^ {0,3}(`{3,}|~{3,})([^\r\n]*)/gm)) {
        if (!fence) fence = mark
        else if (mark.startsWith(fence) && !suffix.trim()) fence = ''
      }
    }
    for (let i = 0; i < blob.size; i += 262144) {
      pending += decoder.decode(await blob.slice(i, i + 262144).arrayBuffer(), { stream: true })
      while (pending.length > size) {
        const chunk = pending.slice(0, size)
        let end = chunk.lastIndexOf('\n\n') + 2
        if (end < size / 2) end = chunk.lastIndexOf('\n') + 1
        if (end < size / 2) end = /[\ud800-\udbff]$/.test(chunk) ? size - 1 : size
        push(pending.slice(0, end))
        pending = pending.slice(end)
      }
    }
    push(pending + decoder.decode())
    return blocks
  }
}
