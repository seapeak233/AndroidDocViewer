// officecrypto-tool 所用的 Node 读取接口。只引入浏览器端的哈希和解密适配。
export { default as createHash } from 'create-hash'
export { createDecipheriv } from 'browserify-aes'
