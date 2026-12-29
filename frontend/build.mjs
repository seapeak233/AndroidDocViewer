import { notices } from './notices.mjs'
import { build } from 'esbuild'
import { gzipSync } from 'node:zlib'
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'

const packages = new Set()
const out = '../docviewer/src/main/assets/docviewer'
mkdirSync(out, { recursive: true })
copyFileSync('src/shell.html', out + '/shell.html')
async function bundle(name) {
  const result = await build({
    entryPoints: ['src/' + name + '.js'],
    bundle: true, minify: true, target: ['chrome100'],
    format: 'iife', write: false, metafile: true, legalComments: 'inline',
    // 用上游 TypeScript 源码打包，保留矢量图渲染，用 WebView 解码常见代码页。
    ...(name === 'rtf' && {
      alias: {
        EMFJS: 'rtf.js/src/emfjs/index.ts', WMFJS: 'rtf.js/src/wmfjs/index.ts',
        codepage: './src/rtf-codepage.js'
      }
    }),
    ...(name === 'office-worker' && {
      inject: ['src/browser-globals.js'],
      alias: { crypto: './src/browser-crypto.js', stream: 'stream-browserify', timers: 'timers-browserify' }
    }),
    external: ['./office.js'],
    define: { ENGINE: JSON.stringify(name), 'import.meta.url': '"about:blank"' }
  })
  for (const path of Object.keys(Object.values(result.metafile.outputs)[0].inputs)) {
    if (path.startsWith('node_modules/')) {
      const parts = path.split('/')
      const start = parts.lastIndexOf('node_modules') + 1
      packages.add(parts.slice(1, start + (parts[start].startsWith('@') ? 2 : 1)).join('/'))
    }
  }
  return result.outputFiles[0].text
}

for (const name of ['text', 'markdown', 'rtf', 'docx', 'pptx', 'excel', 'pdf', 'doc', 'ppt', 'office']) {
  let source = await bundle(name)
  if (['pdf', 'excel', 'office', 'doc', 'markdown'].includes(name)) {
    // Worker 脚本和入口一起分发。保留函数形式，禁用 Worker 时可在原页面运行。
    const worker = await bundle(name + '-worker')
    source = '(() => { function runWorker(){\n' + worker + '\n}\n' + source + '\n})()'
  }
  const data = gzipSync(source, { level: 9 })
  writeFileSync(out + '/' + name + '.js.gz', data)
  console.log(name, Math.ceil(data.length / 1024) + ' KiB')
}
const pdf = 'node_modules/pdfjs-dist/'
rmSync(out + '/pdf', { recursive: true, force: true })
mkdirSync(out + '/pdf')
// 与 pdf.js 的 useSystemFonts、enableXfa 设置对应。扫描件仍需两种图像解码器。
for (const name of ['FoxitSymbol.pfb', 'FoxitDingbats.pfb']) {
  copyFileSync(pdf + 'standard_fonts/' + name, out + '/pdf/' + name)
}
for (const name of ['jbig2.wasm', 'openjpeg.wasm']) {
  writeFileSync(out + '/pdf/' + name + '.gz', gzipSync(readFileSync(pdf + 'wasm/' + name), { level: 9 }))
}

for (const name of readdirSync(pdf + 'cmaps')) {
  if (name.endsWith('.bcmap')) copyFileSync(pdf + 'cmaps/' + name, out + '/pdf/' + name)
}
notices(packages, out)
