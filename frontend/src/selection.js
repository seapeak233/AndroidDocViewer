// 已经选中的内容暂不回收，避免拖动选择手柄跨过渲染边界时丢失选区。
export function selected(node) {
  const selection = getSelection()
  return !selection.isCollapsed && selection.containsNode(node, true)
}

function rangeAt(target, x, y) {
  const cell = target.closest('td')
  const range = document.createRange()
  if (cell) {
    range.selectNodeContents(cell)
  } else {
    const caret = document.caretRangeFromPoint?.(x, y)
    const text = caret?.startContainer
    if (text?.nodeType !== Node.TEXT_NODE || !target.contains(text)) return
    // 纯文本可能整块都是一个节点，只选手指所在的一行。
    const start = text.data.lastIndexOf('\n', caret.startOffset - 1) + 1
    const end = text.data.indexOf('\n', caret.startOffset)
    range.setStart(text, start)
    range.setEnd(text, end < 0 ? text.length : end)
    if (![...range.getClientRects()].some(r => x >= r.left - 3 && x <= r.right + 3 &&
      y >= r.top - 3 && y <= r.bottom + 3)) return
  }
  if (range.toString().trim()) return range
}

// 优先使用原生选区和复制菜单。部分 WebView 只派发触摸事件，松手时补选正文。
export function enableSelection(content) {
  let start, button
  function dismiss() {
    start = null
    button?.remove()
    button = null
  }
  content.addEventListener('touchstart', event => {
    dismiss()
    if (event.touches.length !== 1 || !getSelection().isCollapsed) return
    const { clientX: x, clientY: y } = event.touches[0]
    start = { x, y, time: event.timeStamp }
  }, { passive: true })
  content.addEventListener('touchmove', event => {
    if (!start) return
    const touch = event.touches[0]
    if (Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > 10) dismiss()
  }, { passive: true })
  content.addEventListener('touchcancel', dismiss)
  content.addEventListener('scroll', dismiss, { passive: true, capture: true })
  content.addEventListener('contextmenu', dismiss)
  document.addEventListener('selectionchange', () => {
    if (button && getSelection().isCollapsed) dismiss()
  })
  content.addEventListener('touchend', event => {
    const press = start
    start = null
    if (!press || event.timeStamp - press.time < 500 || !getSelection().isCollapsed) return
    const { x, y } = press
    const range = rangeAt(event.target, x, y)
    if (!range) return
    event.preventDefault()
    getSelection().removeAllRanges()
    getSelection().addRange(range)
    button = document.createElement('button')
    button.className = 'copy-selection'
    button.textContent = navigator.language.startsWith('zh') ? '复制' : 'Copy'
    button.addEventListener('mousedown', event => event.preventDefault())
    button.addEventListener('click', async () => {
      const text = getSelection().toString()
      if (!text) return dismiss()
      if (!document.execCommand('copy')) {
        if (!navigator.clipboard) return
        try { await navigator.clipboard.writeText(text) } catch { return }
        if (getSelection().toString() !== text) return
      }
      getSelection().removeAllRanges()
      dismiss()
    })
    document.body.append(button)
    const { offsetLeft, offsetTop, width, scale } = visualViewport
    const half = button.offsetWidth / (2 * scale)
    const center = Math.max(offsetLeft + half, Math.min(offsetLeft + width - half, x))
    const top = y - offsetTop > 72 / scale ? y - 70 / scale : y + 24 / scale
    button.style.left = center + 'px'
    button.style.top = top + 'px'
    button.style.transform = 'translateX(-50%) scale(' + 1 / scale + ')'
  }, { passive: false })
}
