import { decrypt, isEncrypted } from 'officecrypto-tool'
import { handle } from './worker-handler.js'

let original
handle(async ({ bytes, password }) => {
  if (bytes) {
    if (!isEncrypted(bytes)) return bytes
    original = bytes
    return 'password'
  }
  try {
    return new Uint8Array(await decrypt(original, { password }))
  } catch (error) {
    if (error.message !== 'The password is incorrect') throw new Error('Cannot read encrypted document')
    return 'retry'
  }
})
