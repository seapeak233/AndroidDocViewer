import { readFileSync, readdirSync, writeFileSync } from 'node:fs'

const read = path => readFileSync('node_modules/' + path, 'utf8').trim()
const isc = `Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY
SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.`

export function notices(packages, out) {
  // 预构建的 JSZip、PDF.js 内含依赖，esbuild 只能看到外层包。
  const all = new Set([...packages, 'core-js'])
  function includeDeps(name) {
    const pkg = JSON.parse(read(name + '/package.json'))
    for (const dep of Object.keys(pkg.dependencies || {})) {
      if (!all.has(dep)) {
        all.add(dep)
        includeDeps(dep)
      }
    }
  }
  includeDeps('jszip')
  let text = 'AndroidDocViewer — third-party JavaScript and PDF resources\n' +
    'Distributions have been bundled, minified and compressed. Only selected resources are included.\n' +
    'JSZip and pako are used under the MIT option.\n'
  const section = (name, body) => { text += '\n' + '='.repeat(72) + '\n' + name + '\n\n' + body.trim() + '\n' }
  for (const name of [...all].sort()) {
    const pkg = JSON.parse(read(name + '/package.json'))
    let license
    if (name === 'pptx-preview') {
      license = 'https://github.com/501351981/pptx-preview\n' +
        'Author as listed on npm: ' + pkg.author + '\n' +
        'npm license field: ISC\n' + isc + '\n\n' +
        read(name + '/README.md').split('# 关于授权')[1].split('# 支持作者')[0].trim()
    } else if (name === 'isarray') {
      license = read(name + '/README.md').split('## License')[1]
    } else {
      const files = readdirSync('node_modules/' + name).filter(file => /^(licen[sc]e|notice|copyrightnotice)([.-]|$)/i.test(file))
      if (!files.length) throw Error('Missing license: ' + name)
      license = files.sort().map(file => read(name + '/' + file)).join('\n\n')
      if (name === 'jszip') license = license.split('GPL version 3')[0]
      if (name === 'pdfjs-dist') license = 'Copyright 2024 Mozilla Foundation\n' + license
      if (name === 'docx-preview') license = 'Copyright Volodymyr Baydalka\n' + license
      if (name === 'xlsx') license = 'Copyright 2013-present SheetJS\n' + license
    }
    section(name + ' ' + pkg.version, license)
  }
  section('xlsx-populate (attribution by officecrypto-tool)', readFileSync('xlsx-populate.LICENSE', 'utf8'))
  section('Apache ECharts / d3', read('echarts/licenses/LICENSE-d3'))
  for (const dir of ['cmaps', 'standard_fonts', 'wasm']) {
    const path = 'pdfjs-dist/' + dir + '/'
    for (const file of readdirSync('node_modules/' + path).sort()) {
      if (file.startsWith('LICENSE')) section(path + file, read(path + file))
    }
  }
  writeFileSync(out + '/THIRD_PARTY_NOTICES.txt', text.replaceAll('\r\n', '\n').replace(/[ \t]+$/gm, ''))
}
