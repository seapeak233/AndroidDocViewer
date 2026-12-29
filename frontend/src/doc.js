import { showArchive } from './mhtml.js'
import { mountMsDoc } from '@file-viewer/doc'
import { processor } from './worker.js'
import { content, install } from './viewer.js'
import { mountWordChunk, pageList, wordPages } from './pages.js'

install(async bytes => {
  const worker = await processor()
  const result = await worker.call({ bytes })
  if (result.count) {
    return pageList(result.count, 1 / 1.414, async (host, page) => {
      const section = await worker.call({ page })
      mountWordChunk(host, () => mountMsDoc(host, section))
    })
  }
  worker.close()
  if (result.archive) return showArchive(result.archive)
  mountMsDoc(content, result)
  const root = content.querySelector('.msdoc-root')
  const pages = [...root.querySelectorAll(':scope > .msdoc-layout-page')]
  if (pages.length) return wordPages(pages)
  // 先处理显式分页符，再由 wordPages 对长正文分段。
  const breaks = [...root.querySelectorAll('.msdoc-page-break')]
  // 从末尾切分，每个段落最多搬移一次。
  const sections = []
  for (const marker of breaks.reverse()) {
    if (!root.contains(marker)) continue
    const range = document.createRange()
    range.setStartAfter(marker)
    range.setEnd(root, root.childNodes.length)
    const next = root.cloneNode(false)
    next.append(range.extractContents())
    marker.remove()
    root.after(next)
    sections.push(next)
  }
  return wordPages([root, ...sections.reverse()])
})
