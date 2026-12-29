export function handle(process) {
  if (typeof window !== 'undefined') {
    globalThis.processDocument = process
    return
  }
  self.onmessage = async ({ data }) => {
    try {
      const value = await process(data)
      self.postMessage({ value }, value instanceof Uint8Array ? [value.buffer] : [])
    } catch (error) {
      self.postMessage({ error: error.message || 'Document processing failed' })
    }
  }
}
