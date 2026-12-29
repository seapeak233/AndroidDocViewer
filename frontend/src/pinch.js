import { content } from './viewer.js'

// 只在可重排的阅读器中禁用整页缩放。单指滚动、选字仍由 WebView 处理。
export function enablePinch(setSize) {
  document.querySelector('meta[name="viewport"]').content =
    'width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=1,user-scalable=no'
  content.style.touchAction = 'pan-x pan-y'
  const distance = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
  let span = 0
  function reset(event) {
    span = 0
    if (event.touches.length !== 2) return
    event.preventDefault()
    span = distance(event.touches[0], event.touches[1])
  }
  content.addEventListener('touchstart', reset, { passive: false })
  content.addEventListener('touchend', reset, { passive: false })
  content.addEventListener('touchcancel', () => { span = 0 })
  content.addEventListener('touchmove', event => {
    if (event.touches.length !== 2) return
    event.preventDefault()
    const a = event.touches[0], b = event.touches[1]
    const next = distance(a, b)
    if (next < 12) return
    if (span < 12) { span = next; return }
    // 每跨过约 12% 调整一档，保留余量，避免在临界点来回跳动。
    const steps = Math.trunc(Math.log(next / span) / Math.log(1.12))
    if (!steps) return
    const size = parseFloat(getComputedStyle(content).fontSize)
    // 宿主可指定 8–72px，超出手势范围时仍允许逐档回到正常范围。
    const min = 8, max = Math.max(36, size)
    const target = Math.max(min, Math.min(max, size + steps * 3))
    span = target === size ? next : span * 1.12 ** steps
    if (target === size) return

    // 以双指中点所在的单元格或段落为锚点，排版后尽量保持原来的阅读位置。
    const x = (a.clientX + b.clientX) / 2
    const y = (a.clientY + b.clientY) / 2
    const anchor = document.elementFromPoint(x, y)?.closest('td,p,li,pre,section,table,.rtf > div')
      || content.firstElementChild
    if (!anchor) return
    const before = anchor.getBoundingClientRect()
    setSize(target)
    const after = anchor.getBoundingClientRect()
    const dx = before.width ? (x - before.left) * after.width / before.width : 0
    const dy = before.height ? (y - before.top) * after.height / before.height : 0
    content.scrollBy(after.left + dx - x, after.top + dy - y)
  }, { passive: false })
}
