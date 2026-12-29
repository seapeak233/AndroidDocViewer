// 部分知识库导出的 .doc 实际是 multipart/related，正文和图片分别编码。
function headers(source) {
  const end = /\r?\n\r?\n/.exec(source.slice(0, 16384))
  if (!end) return null
  const fields = new Map()
  for (const line of source.slice(0, end.index).replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) {
    const colon = line.indexOf(':')
    if (colon > 0) fields.set(line.slice(0, colon).toLowerCase(), line.slice(colon + 1).trim())
  }
  return { fields, offset: end.index + end[0].length }
}

function decode(body, encoding) {
  if (encoding === 'base64') {
    const binary = atob(body)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i)
    return bytes
  }
  const bytes = new TextEncoder().encode(body)
  if (encoding !== 'quoted-printable') return bytes
  let length = 0
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] === 61) {
      if (bytes[i + 1] === 10) { i++; continue }
      if (bytes[i + 1] === 13 && bytes[i + 2] === 10) { i += 2; continue }
      const pair = String.fromCharCode(bytes[i + 1], bytes[i + 2])
      if (/^[\da-f]{2}$/i.test(pair)) {
        bytes[length++] = parseInt(pair, 16)
        i += 2
        continue
      }
    }
    bytes[length++] = bytes[i]
  }
  return bytes.subarray(0, length)
}

function bitmap(bytes) {
  if (bytes.length < 12) return
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  const magic = view.getUint32(0)
  if (magic === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a) return 'image/png'
  if (magic >>> 8 === 0xffd8ff) return 'image/jpeg'
  if (magic === 0x47494638) return 'image/gif'
  if (magic === 0x52494646 && view.getUint32(8) === 0x57454250) return 'image/webp'
}

export function readArchive(bytes) {
  const utf8 = new TextDecoder()
  const root = headers(utf8.decode(bytes.subarray(0, 16384)))
  const type = root?.fields.get('content-type') || ''
  if (!/^multipart\/related\s*;/i.test(type)) return
  const boundary = /;\s*boundary\s*=\s*(?:"([^"]+)"|([^;\s]+))/i.exec(type)
  if (!boundary) throw new Error('Missing archive boundary')
  const marker = '\n--' + (boundary[1] || boundary[2])
  const source = utf8.decode(bytes)
  const images = new Map()
  let html
  let start = source.indexOf(marker)
  while (start >= 0) {
    start += marker.length
    if (source.startsWith('--', start)) break
    const end = source.indexOf(marker, start)
    if (end < 0) break
    const part = source.slice(start, end).trimStart()
    start = end
    const info = headers(part)
    if (!info) continue
    const { fields, offset } = info
    const mime = fields.get('content-type') || ''
    const encoding = fields.get('content-transfer-encoding')?.toLowerCase()
    const body = part.slice(offset)
    if (!html && /^text\/html\b/i.test(mime)) {
      const charset = /;\s*charset\s*=\s*"?([^";\s]+)/i.exec(mime)?.[1]
      html = new TextDecoder(charset).decode(decode(body, encoding))
    } else if (encoding === 'base64') {
      const location = fields.get('content-location')
      const id = fields.get('content-id')?.replace(/^<|>$/g, '')
      if (!location && !id) continue
      const data = decode(body, encoding)
      const type = bitmap(data)
      if (!type) continue
      const image = new Blob([data], { type })
      if (id) images.set('cid:' + id, image)
      if (location) {
        images.set(location, image)
        // 导出器会将相对图片名写成 file:///C:/...，只在归档内匹配。
        images.set(location.split('/').pop(), image)
      }
    }
  }
  if (!html) throw new Error('Missing archive HTML')
  return { archive: { html, images } }
}
