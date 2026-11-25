import { buildUrl, ensureCsrf, fallbackMessage, readCookie } from './http'

/**
 * Multipart upload with progress (XMLHttpRequest — fetch has no upload progress). Same result shape as apiRequest
 * and never throws:
 *   const res = await uploadRequest({ url: `/assignments/${id}/submit`, data: formData, onProgress: setPct, signal })
 *   if (!res.ok) …   // { ok, status, data, meta, message, code, errors, aborted }
 * Sanctum SPA: fetches the CSRF cookie first, sends X-XSRF-TOKEN, and retries once after a 419.
 */
export async function uploadRequest({ url, data, method = 'POST', onProgress, signal }) {
  await ensureCsrf()
  let res = await send({ url, data, method, onProgress, signal })
  if (res.status === 419) {
    await ensureCsrf(true)
    res = await send({ url, data, method, onProgress, signal })
  }
  return res
}

const base = (fields) => ({ ok: false, status: 0, data: null, meta: null, message: '', code: undefined, errors: undefined, aborted: false, ...fields })

function send({ url, data, method, onProgress, signal }) {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve(base({ aborted: true }))
    const xhr = new XMLHttpRequest()
    xhr.open(method, buildUrl(url))
    xhr.withCredentials = true
    xhr.setRequestHeader('Accept', 'application/json')
    xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest')
    const xsrf = readCookie('XSRF-TOKEN')
    if (xsrf) xhr.setRequestHeader('X-XSRF-TOKEN', xsrf)

    if (onProgress && xhr.upload) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && e.total > 0) onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100)))
      }
    }

    const abort = () => xhr.abort()
    signal?.addEventListener('abort', abort, { once: true })
    const done = (value) => {
      signal?.removeEventListener('abort', abort)
      resolve(value)
    }

    xhr.onabort = () => done(base({ aborted: true }))
    xhr.onerror = () => done(base({ message: fallbackMessage(0), code: 'network' }))
    xhr.onload = () => {
      const status = xhr.status
      let envelope = null
      if ((xhr.getResponseHeader('content-type') || '').includes('application/json')) {
        try {
          envelope = JSON.parse(xhr.responseText)
        } catch {
          envelope = null
        }
      }
      if (status >= 200 && status < 300 && envelope?.success !== false) {
        return done(base({ ok: true, status, data: envelope?.data ?? null, meta: envelope?.meta ?? null, message: envelope?.message || '' }))
      }
      if (!envelope && status >= 502 && status <= 504) return done(base({ status, message: fallbackMessage(0), code: 'network' }))
      if (status === 413) return done(base({ status, code: 'file-too-large', message: 'The file is too large for the server to accept.' }))
      done(
        base({
          status,
          message: envelope?.message || fallbackMessage(status),
          code: envelope?.code || (status >= 500 ? 'server-error' : undefined),
          errors: envelope?.errors && typeof envelope.errors === 'object' && !Array.isArray(envelope.errors) ? envelope.errors : undefined,
          data: envelope?.data ?? null,
        }),
      )
    }
    xhr.send(data)
  })
}
