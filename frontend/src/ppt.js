import { parsePpt, renderSlideSvg, createCanvasTextMeasurer } from '@file-viewer/ppt'
import { install, requestPassword } from './viewer.js'
import { pageList } from './pages.js'

async function parse(bytes) {
  let password
  for (;;) {
    try {
      return parsePpt(bytes, { password })
    } catch (error) {
      if (!['ENCRYPTED_PPT', 'PASSWORD_INVALID'].includes(error.code)) throw error
      password = await requestPassword(error.code === 'PASSWORD_INVALID')
    }
  }
}

install(async bytes => {
  const model = await parse(bytes)
  const textMeasurer = createCanvasTextMeasurer(document)
  return pageList(model.slides.length, model.size.width / model.size.height, (host, number) => {
    host.innerHTML = renderSlideSvg(model, number - 1, {
      textMeasurer, textLayout: 'measured', mediaControls: false
    })
  })
})
