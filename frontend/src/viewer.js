import { enableSelection } from './selection.js'

export const content = document.getElementById('content')
export const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve))
export const controls = {}
const status = document.getElementById('status')
const bar = document.getElementById('bar')
const label = (zh, en) => navigator.language.startsWith('zh') ? zh : en
let page = 1, size = 16
status.textContent = label('正在打开文档…', 'Opening document…')

export function fail() {
  status.hidden = false
  status.textContent = label('无法预览，请检查文件格式和读取权限。', 'Cannot preview. Check the file format and read access.')
}

export function requestPassword(retry) {
  const dialog = document.getElementById('password')
  const input = dialog.querySelector('input')
  dialog.querySelector('label').textContent = retry
    ? label('密码错误，请重试', 'Incorrect password. Try again.')
    : label('输入文档密码', 'Enter document password')
  dialog.querySelector('[value=open]').textContent = label('打开', 'Open')
  dialog.querySelector('[value=cancel]').textContent = label('取消', 'Cancel')
  dialog.returnValue = ''
  dialog.showModal()
  return new Promise((resolve, reject) => {
    dialog.onclose = () => {
      const password = input.value
      input.value = ''
      if (dialog.returnValue === 'open' && password) resolve(password)
      else reject(new Error('Cancelled'))
    }
  })
}

function button(text, title, action) {
  const node = document.createElement('button')
  node.textContent = text
  node.setAttribute('aria-label', title)
  node.onclick = action
  bar.append(node)
  return node
}

function toolbar({ pageCount, sheets, fontSize }) {
  if (sheets) {
    const select = document.createElement('select')
    select.setAttribute('aria-label', label('工作表', 'Worksheet'))
    sheets.forEach(name => select.add(new Option(name)))
    select.onchange = () => controls.selectSheet(select.selectedIndex)
    bar.append(select)
  }
  if (pageCount > 1) {
    const prev = button('‹', label('上一页', 'Previous page'), () => controls.goToPage(page - 1))
    const input = document.createElement('input')
    input.id = 'page'
    input.inputMode = 'numeric'
    input.setAttribute('aria-label', label('跳转到页', 'Go to page'))
    input.onfocus = () => input.select()
    input.onkeydown = event => { if (event.key === 'Enter') input.blur() }
    input.onchange = () => {
      controls.goToPage(Number(input.value))
      input.value = page
    }
    bar.append(input, '/ ' + pageCount)
    const next = button('›', label('下一页', 'Next page'), () => controls.goToPage(page + 1))
    controls.updatePage = () => {
      input.value = page
      prev.disabled = page <= 1
      next.disabled = page >= pageCount
    }
    controls.updatePage()
  }
  if (fontSize) {
    size = fontSize
    button('A−', label('缩小字号', 'Smaller text'), () => controls.setFontSize(Math.max(8, size - 2)))
    button('A+', label('放大字号', 'Larger text'), () => controls.setFontSize(Math.min(72, size + 2)))
  }
}

export function emit(type, data) {
  if (type === 'pageChanged') {
    page = data.page
    controls.updatePage?.()
  }
  if (type === 'fontSizeChanged') size = data.fontSize
}

export function install(render) {
  enableSelection(content)
  document.addEventListener('click', event => {
    if (event.target.closest('a')) {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
  }, true)
  async function open() {
    const response = await fetch('document')
    if (!response.ok) throw new Error('Unreadable document')
    if (ENGINE === 'text' || ENGINE === 'markdown') {
      const blob = await response.blob()
      if (!blob.size) throw new Error('Empty document')
      return render(blob)
    }
    let bytes = new Uint8Array(await response.arrayBuffer())
    if (!bytes.length) throw new Error('Empty document')
    // Office 密码模块仅用于 OLE 容器，旧版 PPT 自带密码处理。
    if (['doc', 'docx', 'excel', 'pptx'].includes(ENGINE) && bytes[0] === 0xd0 && bytes[1] === 0xcf) {
      await import('./office.js')
      bytes = await window.openOfficeBytes(bytes, requestPassword)
    }
    return render(bytes)
  }
  open().then(info => {
    toolbar(info)
    status.hidden = true
  }).catch(fail)
}

export function showText(text, page, target = content) {
  const article = document.createElement('article')
  article.className = 'plain-text'
  article.textContent = text
  target.replaceChildren(article)
  article.setAttribute('aria-label', label('纯文本预览', 'Text-only preview'))
}
