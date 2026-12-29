import { read, utils } from 'xlsx'
import { handle } from './worker-handler.js'

let book, names
handle(({ bytes, index, block, open }) => {
  if (bytes) {
    const signature = new DataView(bytes.buffer).getUint32(0)
    if (signature !== 0x504b0304 && signature !== 0xd0cf11e0) throw new Error('Invalid workbook')
    book = read(bytes, { type: 'array', cellHTML: false, cellFormula: false })
    names = book.SheetNames.filter((_, i) => !book.Workbook?.Sheets?.[i]?.Hidden)
    if (!names.length) throw new Error('No visible worksheets')
  }
  const sheet = book.Sheets[names[index]]
  const { s, e } = utils.decode_range(sheet['!ref'] || 'A1')
  if (s.c < 0 || s.r < 0 || e.c < s.c || e.r < s.r || e.c >= 16384 || e.r >= 1048576) {
    throw new Error('Invalid worksheet range')
  }
  const stride = Math.max(1, Math.min(80, Math.floor(8000 / (e.c - s.c + 1))))
  const start = s.r + stride * block
  const end = Math.min(e.r, start + stride - 1)
  // 合并单元格按当前块裁剪，后续块保留占位，正文只出现一次。
  const spans = new Map()
  for (const merge of sheet['!merges'] || []) {
    const top = Math.max(start, merge.s.r)
    const bottom = Math.min(end, merge.e.r)
    const left = Math.max(s.c, merge.s.c)
    const right = Math.min(e.c, merge.e.c)
    if (top > bottom || left > right) continue
    for (let r = top; r <= bottom; r++) {
      for (let c = left; c <= right; c++) spans.set(r * 16384 + c, null)
    }
    spans.set(top * 16384 + left, {
      height: bottom - top + 1, width: right - left + 1,
      continued: top > merge.s.r, continues: bottom < merge.e.r
    })
  }
  const values = []
  for (let r = start; r <= end; r++) {
    const row = []
    for (let c = s.c; c <= e.c; c++) {
      const span = spans.get(r * 16384 + c)
      if (span === null) continue
      const cell = span?.continued ? null : sheet[utils.encode_cell({ r, c })]
      const text = cell ? utils.format_cell(cell) : ''
      row.push(span ? { text, ...span } : text)
    }
    values.push(row)
  }
  if (!open) return { start, values }
  // 首次打开时确定列宽，滚动和切表后都不因新数据改变横向布局。
  const columns = []
  for (let c = s.c; c <= e.c; c++) {
    let width = 7
    for (let r = s.r; r <= Math.min(s.r + 19, e.r) && width < 20; r++) {
      const cell = sheet[utils.encode_cell({ r, c })]
      if (!cell) continue
      const sample = utils.format_cell(cell).slice(0, 40).replace(/[^\x00-\xff]/g, 'xx')
      width = Math.max(width, Math.ceil(sample.length * .56) + 2)
    }
    columns.push({ label: utils.encode_col(c), width: Math.min(width, 20) })
  }
  return { names, columns, stride, total: e.r - s.r + 1, start, values }
})
