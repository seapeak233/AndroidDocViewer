import { selected as hasSelection } from './selection.js'
import { enablePinch } from './pinch.js'
import { controls, content, fail, install, nextFrame } from './viewer.js'
import { processor } from './worker.js'

async function rowsFor({ values, start }) {
  const body = document.createElement('tbody')
  let budget = 0
  for (const [i, row] of values.entries()) {
    const tr = body.insertRow()
    const th = document.createElement('th')
    th.textContent = start + i + 1
    tr.append(th)
    for (const value of row) {
      const td = tr.insertCell()
      if (typeof value === 'string') td.textContent = value
      else {
        td.textContent = value.text
        td.colSpan = value.width
        td.rowSpan = value.height
        if (value.continued) td.classList.add('continued')
        if (value.continues) td.classList.add('continues')
      }
      if (++budget % 800 === 0) await nextFrame()
    }
  }
  return body
}

function grid({ columns, total, stride }) {
  const table = document.createElement('table')
  const group = document.createElement('colgroup')
  table.append(group)
  const header = table.createTHead().insertRow()
  for (const { label, width } of [{ label: '', width: 4 }, ...columns]) {
    const col = document.createElement('col')
    col.style.width = label ? width + 'em' : '64px'
    group.append(col)
    const th = document.createElement('th')
    th.textContent = label
    header.append(th)
  }
  // 轻触单元格时标出行列，长按选字交给系统。
  let active
  table.addEventListener('click', event => {
    const cell = event.target.closest('td')
    if (!cell || !getSelection().isCollapsed) return
    const repeated = cell === active
    for (const node of table.querySelectorAll('.active')) node.classList.remove('active')
    active = repeated ? null : cell
    if (!active) return
    active.classList.add('active')
    active.parentNode.firstChild.classList.add('active')
    const rect = active.getBoundingClientRect()
    for (const th of header.cells) {
      const box = th.getBoundingClientRect()
      if (th.cellIndex && box.left >= rect.left - 1 && box.right <= rect.right + 1) th.classList.add('active')
    }
  })
  function remove(block) {
    if (active && block.body.contains(active)) {
      active = null
      for (const node of header.querySelectorAll('.active')) node.classList.remove('active')
    }
    block.body.remove()
  }
  function spacer() {
    const body = table.createTBody()
    body.className = 'spacer'
    body.setAttribute('aria-hidden', 'true')
    body.insertRow().append(document.createElement('th'))
    return body
  }
  const top = spacer(), bottom = spacer()
  // 用相对字号估算离屏行高。百万行工作表须避开 WebView 的布局高度上限。
  function reserve(body, count) {
    body.hidden = count === 0
    body.firstChild.style.height = 'min(' + (count * 2.32) + 'em + ' + count + 'px,' +
      (count / total * 16000000) + 'px)'
  }
  const blocks = []
  function fit() {
    reserve(top, blocks[0].index * stride)
    reserve(bottom, Math.max(0, total - (blocks.at(-1).index + 1) * stride))
  }
  // 替换上方占位或释放旧行时，抵消真实行高和估计值之差。
  function preserve(anchor, update) {
    const before = anchor.getBoundingClientRect().top
    update()
    fit()
    content.scrollTop += anchor.getBoundingClientRect().top - before
  }
  function mount(index, body, reset = false) {
    if (reset) {
      for (const block of blocks) remove(block)
      blocks.length = 0
    }
    if (blocks.length && index < blocks[0].index) {
      preserve(blocks[0].body, () => {
        top.after(body)
        blocks.unshift({ index, body })
      })
    } else {
      bottom.before(body)
      blocks.push({ index, body })
      fit()
    }
  }
  function next() {
    const height = content.clientHeight
    if (!height) return
    const first = blocks[0], last = blocks.at(-1)
    const y = first.body.getBoundingClientRect().top
    const end = last.body.getBoundingClientRect().bottom
    // 快速拖动滚动条时直接定位，不逐块追赶。
    if ((y > height * 2 && first.index > 0) || (end < -height && (last.index + 1) * stride < total)) {
      const above = y > 0
      const gap = (above ? top : bottom).getBoundingClientRect()
      const start = above ? 0 : (last.index + 1) * stride
      const rows = above ? first.index * stride : total - start
      const offset = Math.floor(Math.max(0, -gap.top) / gap.height * rows)
      return { index: Math.floor((start + Math.min(rows - 1, offset)) / stride), reset: true }
    }
    if (end < height * 2 && (last.index + 1) * stride < total) return { index: last.index + 1 }
    if (y > -height && first.index > 0) return { index: first.index - 1 }
    while (blocks.length > 1 && blocks[0].body.getBoundingClientRect().bottom < -height * 2) {
      if (hasSelection(blocks[0].body)) break
      preserve(blocks[1].body, () => remove(blocks.shift()))
    }
    while (blocks.length > 1 && blocks.at(-1).body.getBoundingClientRect().top > height * 3) {
      if (hasSelection(blocks.at(-1).body)) break
      remove(blocks.pop())
      fit()
    }
  }
  function position() {
    const edge = header.offsetHeight
    const block = blocks.find(b => b.body.getBoundingClientRect().bottom > edge) || blocks.at(-1)
    const rows = block.body.rows
    const row = Array.from(rows).find(r => r.getBoundingClientRect().bottom > edge) || rows[rows.length - 1]
    const rect = row.getBoundingClientRect()
    return {
      block: block.index, row: row.sectionRowIndex,
      offset: Math.max(0, Math.min(1, (edge - rect.top) / rect.height)),
      left: content.scrollLeft / parseFloat(getComputedStyle(content).fontSize)
    }
  }
  function restore(saved) {
    content.replaceChildren(table)
    const rect = blocks[0].body.rows[saved.row].getBoundingClientRect()
    const y = content.scrollTop + rect.top + saved.offset * rect.height - header.offsetHeight
    content.scrollTo(saved.left * parseFloat(getComputedStyle(content).fontSize), y < 1 ? 0 : y)
  }
  return { mount, next, position, restore }
}

install(async bytes => {
  content.className = 'sheet'
  const worker = await processor()
  const positions = new Map()
  let current = -1, selected = 0, view, sheets, running = false
  async function pump(initial = false) {
    if (running) return
    running = true
    try {
      for (;;) {
        if (current !== selected) {
          const index = selected
          const saved = positions.get(index) || { block: 0, row: 0, offset: 0, left: 0 }
          const data = await worker.call({ bytes, index, block: saved.block, open: true })
          bytes = null
          const body = await rowsFor(data)
          if (index !== selected) continue
          if (view) positions.set(current, view.position())
          sheets = data.names
          current = index
          view = grid(data)
          view.mount(saved.block, body)
          view.restore(saved)
          if (initial) return
        }
        const request = view.next()
        if (!request) return
        const data = await worker.call({ index: current, block: request.index })
        const body = await rowsFor(data)
        if (current === selected) view.mount(request.index, body, request.reset)
      }
    } finally {
      running = false
    }
  }
  await pump(true)
  const refresh = () => pump().catch(fail)
  controls.selectSheet = index => {
    if (!Number.isInteger(index) || index < 0 || index >= sheets.length) return false
    selected = index
    refresh()
    return true
  }
  enablePinch(size => {
    content.style.fontSize = size + 'px'
    requestAnimationFrame(refresh)
  })
  content.addEventListener('scroll', refresh, { passive: true })
  new ResizeObserver(refresh).observe(content)
  refresh()
  return { sheets }
})
