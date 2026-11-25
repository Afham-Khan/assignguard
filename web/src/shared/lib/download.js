import { buildUrl, ensureCsrf } from '@/core/http'

const filenameFrom = (header) => {
  if (!header) return null
  const star = /filename\*=UTF-8''([^;]+)/i.exec(header)
  if (star) {
    try {
      return decodeURIComponent(star[1])
    } catch {
      return star[1]
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(header)
  return plain ? plain[1] : null
}

/**
 * Download a protected file (submission version, CSV export) with the session cookie and save it.
 *   const res = await downloadFile({ url: `/versions/${id}/download`, fallbackName: 'submission.pdf' })
 *   if (!res.ok) toast.error(res.message)
 */
export async function downloadFile({ url, params, method = 'GET', fallbackName = 'download' }) {
  if (method !== 'GET') await ensureCsrf()
  let response
  try {
    response = await fetch(buildUrl(url, params), { method, credentials: 'include', headers: { Accept: '*/*', 'X-Requested-With': 'XMLHttpRequest' } })
  } catch {
    return { ok: false, message: "Can't reach AssignGuard. Check your connection and try again." }
  }
  if (!response.ok) {
    let message = 'The download failed. Try again.'
    try {
      const body = await response.json()
      if (body?.message) message = body.message
    } catch {
      /* not JSON */
    }
    return { ok: false, status: response.status, message }
  }
  const blob = await response.blob()
  const name = filenameFrom(response.headers.get('content-disposition')) || fallbackName
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
  return { ok: true, name }
}
