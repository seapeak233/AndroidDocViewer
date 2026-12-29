// runWorker 由 build.mjs 为各格式单独打包，脚本只来自随包分发的资源。
export async function startWorker() {
  let url, worker
  try {
    const source = '(' + runWorker.toString() + ')();postMessage("started")'
    url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
    worker = new Worker(url)
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('worker timeout')), 4000)
      worker.onmessage = event => {
        if (event.data === 'started') {
          clearTimeout(timer)
          resolve()
        }
      }
      worker.onerror = () => {
        clearTimeout(timer)
        reject(new Error('worker unavailable'))
      }
    })
    worker.onmessage = worker.onerror = null
    return worker
  } catch {
    worker?.terminate()
    runWorker()
    return null
  } finally {
    if (url) URL.revokeObjectURL(url)
  }
}

// 调用方须等待上一次 call 结束后再发送下一个请求。
export async function processor() {
  const worker = await startWorker()
  if (!worker) {
    const call = globalThis.processDocument
    delete globalThis.processDocument
    return { call, close() {} }
  }
  return {
    call(data) {
      return new Promise((resolve, reject) => {
        worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data.value)
        worker.onerror = () => reject(new Error('Document processing failed'))
        worker.postMessage(data, data.bytes ? [data.bytes.buffer] : [])
      })
    },
    close() { worker.terminate() }
  }
}

export async function processOnce(bytes) {
  const worker = await processor()
  try {
    return await worker.call({ bytes })
  } finally {
    worker.close()
  }
}
