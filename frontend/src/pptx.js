import { init } from 'pptx-preview'
import { install } from './viewer.js'
import { pageList } from './pages.js'

install(async bytes => {
  const width = 960
  const viewer = init(document.createElement('div'), { width, mode: 'list' })
  await viewer.load(bytes.buffer)
  const renderer = viewer.htmlRender
  const ratio = width / renderer.renderPort.height
  const fit = new ResizeObserver(entries => {
    for (const { target, contentRect } of entries) {
      if (target.firstElementChild) target.firstElementChild.style.zoom = contentRect.width / width
    }
  })
  return pageList(viewer.slideCount, ratio, (host, number) => {
    renderer.wrapper = host
    renderer.renderSlide(number - 1)
    host.firstElementChild.style.zoom = host.clientWidth / width
    fit.observe(host)
  })
})
