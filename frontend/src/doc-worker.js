import { readArchive } from './mhtml-worker.js'
import { parseMsDoc, renderMsDoc } from '@file-viewer/doc'
import { handle } from './worker-handler.js'

let parsed
const stride = 32
handle(({ bytes, page }) => {
  if (bytes) {
    if (bytes[0] !== 0xd0) {
      const result = readArchive(bytes)
      if (result) return result
    }
    parsed = parseMsDoc(bytes.buffer)
    if (parsed.blocks.length > 256) return { count: Math.ceil(parsed.blocks.length / stride) }
  }
  const start = (page - 1) * stride
  const model = page ? { ...parsed, blocks: parsed.blocks.slice(start, start + stride) } : parsed
  const { html, css, layoutPages } = renderMsDoc(model)
  return { html, css, layoutPages }
})
