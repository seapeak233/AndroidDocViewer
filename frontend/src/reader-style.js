import { enablePinch } from './pinch.js'
import { controls, content, emit } from './viewer.js'

export function applyReaderStyle({ fontSize, family, color, height, colors }, currentBlock) {
  const style = content.style
  style.fontSize = fontSize + 'px'
  if (family) style.fontFamily = family
  if (color) style.color = color
  if (height) style.lineHeight = height
  for (const key of ['background', 'block', 'border', 'secondary', 'link', 'inline']) {
    if (colors?.[key]) style.setProperty('--' + key, colors[key])
  }
  function resize(size) {
    style.fontSize = size + 'px'
    emit('fontSizeChanged', { fontSize: size })
  }
  enablePinch(resize)
  controls.setFontSize = size => {
    if (!Number.isFinite(size) || size < 8 || size > 72) return false
    const host = currentBlock?.()
    const offset = host && (content.scrollTop - host.offsetTop) / host.offsetHeight
    resize(size)
    if (host) content.scrollTop = host.offsetTop + offset * host.offsetHeight
    return true
  }
}
