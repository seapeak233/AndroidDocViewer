import MarkdownIt from 'markdown-it'
import { handle } from './worker-handler.js'

const md = new MarkdownIt({ html: false })
// 列按内容取宽，表格只在自己的容器内横向滚动。
md.renderer.rules.table_open = () => '<div class="table-scroll"><table>'
md.renderer.rules.table_close = () => '</table></div>'
// 仅显示内嵌的位图，外部图片只显示替代文字。
const image = md.renderer.rules.image
md.renderer.rules.image = (tokens, index, ...rest) => {
  const token = tokens[index]
  return /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(token.attrGet('src'))
    ? image(tokens, index, ...rest) : md.utils.escapeHtml(token.content)
}
handle(({ text }) => md.render(text))
