import { processor } from './worker.js'

window.openOfficeBytes = async (bytes, requestPassword) => {
  const worker = await processor()
  try {
    let result = await worker.call({ bytes })
    while (typeof result === 'string') {
      const password = await requestPassword(result === 'retry')
      result = await worker.call({ password })
    }
    return result
  } finally {
    worker.close()
  }
}
