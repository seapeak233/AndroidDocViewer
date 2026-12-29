// rtf.js 只读 cptable[codepage].dec[byteOrPair]。按需解码，避免打包整套码表。
// 两个独立的单字节字符不能被当作一个双字节字符。
const names = {
  874: 'windows-874', 932: 'shift_jis', 936: 'gbk', 949: 'euc-kr', 950: 'big5',
  10000: 'macintosh', 10007: 'x-mac-cyrillic'
}
const tables = Object.create(null)
for (const [id, name] of Object.entries(names)) tables[id] = table(name)
for (let id = 1250; id <= 1258; id++) tables[id] = table('windows-' + id)

function table(name) {
  let decoder
  return { dec: new Proxy(Object.create(null), {
    get(cache, key) {
      if (key in cache) return cache[key]
      decoder ??= new TextDecoder(name)
      const n = Number(key)
      const bytes = n < 256 ? [n] : [n >> 8, n & 255]
      const text = decoder.decode(new Uint8Array(bytes))
      const valid = !text.includes('\uFFFD') && [...text].length === 1
      return cache[key] = valid ? text : n < 256 ? '\uFFFD' : undefined
    }
  }) }
}
export default tables
