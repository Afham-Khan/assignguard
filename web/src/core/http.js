/**
 * apiRequest — the ONLY way the web app talks to the API. It never throws.
 *
 *   const res = await apiRequest({ url: '/courses', method: 'POST', body })
 *   if (!res.ok) return toast.error(res.message)
 *
 * Returns { ok, status, data, meta, message, code, errors, aborted }  (envelope: ARCHITECTURE §3).
 * - `url` is relative to /api/v1 ("/courses/4"); a path starting with /api/ or /sanctum/ is used as is.
 * - `params` → query string (null/undefined/'' skipped, arrays as key[]=a&key[]=b).
 * - `body` as JSON, or FormData untouched (multipart uploads).
 * - Sanctum SPA auth: before the first mutating request it GETs /sanctum/csrf-cookie once, then sends the
 *   XSRF-TOKEN cookie back as X-XSRF-TOKEN. A 419 refreshes the cookie and retries once.
 * - 401: calls the unauthorized handler (providers.jsx clears the auth cache and sends the browser to
 *   /login?next=…). `redirectOn401: false` opts out (GET /auth/me, the login form itself).
 */

export const API_PREFIX = '/api/v1'
const CSRF_URL = '/sanctum/csrf-cookie'
const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

let csrfReady = false
let csrfPromise = null
let onUnauthorized = null

/** Wired once by app/providers.jsx. */
export const setUnauthorizedHandler = (fn) => {
  onUnauthorized = fn
}

export const toApiPath = (url) => {
  if (/^https?:\/\//.test(url) || url.startsWith('/api/') || url.startsWith('/sanctum/')) return url
  return `${API_PREFIX}${url.startsWith('/') ? url : `/${url}`}`
}

export const toQuery = (params) => {
  if (!params) return ''
  const qs = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return
    if (Array.isArray(value)) value.forEach((v) => v !== undefined && v !== null && v !== '' && qs.append(`${key}[]`, String(v)))
    else if (typeof value === 'boolean') qs.append(key, value ? '1' : '0')
    else qs.append(key, String(value))
  })
  const s = qs.toString()
  return s ? `?${s}` : ''
}

export const buildUrl = (url, params) => {
  const path = toApiPath(url)
  const query = toQuery(params)
  if (!query) return path
  return path.includes('?') ? `${path}&${query.slice(1)}` : `${path}${query}`
}

export const readCookie = (name) => {
  if (typeof document === 'undefined') return null
  const hit = document.cookie.split('; ').find((c) => c.startsWith(`${name}=`))
  if (!hit) return null
  try {
    return decodeURIComponent(hit.slice(name.length + 1))
  } catch {
    return hit.slice(name.length + 1)
  }
}

/** GET /sanctum/csrf-cookie once per page load (single flight). `force` after a 419. */
export const ensureCsrf = async (force = false) => {
  if (csrfReady && !force && readCookie('XSRF-TOKEN')) return true
  if (!csrfPromise) {
    csrfPromise = fetch(CSRF_URL, { credentials: 'include', headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' } })
      .then((r) => {
        csrfReady = r.ok || r.status === 204
        return csrfReady
      })
      .catch(() => false)
      .finally(() => {
        csrfPromise = null
      })
  }
  return csrfPromise
}

const parse = async (response) => {
  const type = response.headers.get('content-type') || ''
  if (!type.includes('application/json')) return null
  try {
    return await response.json()
  } catch {
    return null
  }
}

export const fallbackMessage = (status) => {
  if (status === 0) return "Can't reach AssignGuard. Check your connection and try again."
  if (status === 401) return 'Please sign in again.'
  if (status === 403) return "You don't have permission to do that."
  if (status === 404) return "We couldn't find that."
  if (status === 419) return 'Your session expired. Refresh the page and try again.'
  if (status === 429) return 'Too many attempts. Wait a minute and try again.'
  if (status >= 500) return 'Something went wrong on our side. Try again in a moment.'
  return 'Something went wrong. Try again.'
}

const send = async ({ url, method, body, params, signal, headers: extra }) => {
  const headers = new Headers(extra)
  headers.set('Accept', 'application/json')
  headers.set('X-Requested-With', 'XMLHttpRequest')
  const xsrf = readCookie('XSRF-TOKEN')
  if (xsrf) headers.set('X-XSRF-TOKEN', xsrf)

  const init = { method, headers, credentials: 'include', signal, cache: 'no-store' }
  if (body !== undefined && body !== null) {
    if (typeof FormData !== 'undefined' && body instanceof FormData) {
      init.body = body
    } else {
      headers.set('Content-Type', 'application/json')
      init.body = JSON.stringify(body)
    }
  }
  try {
    return { response: await fetch(buildUrl(url, params), init) }
  } catch (error) {
    return { response: null, aborted: error?.name === 'AbortError' }
  }
}

const result = (fields) => ({
  ok: false,
  status: 0,
  data: null,
  meta: null,
  message: '',
  code: undefined,
  errors: undefined,
  aborted: false,
  ...fields,
})

/** Laravel validation errors are `{ field: [msg] }`; normalise anything else to the same shape. */
const normaliseErrors = (errors) => {
  if (!errors || typeof errors !== 'object') return undefined
  if (Array.isArray(errors)) {
    const out = {}
    errors.forEach((e) => {
      if (e?.path) out[e.path] = [e.message]
    })
    return out
  }
  return errors
}

export async function apiRequest({ url, method = 'GET', body, params, signal, headers, redirectOn401 = true }) {
  const verb = method.toUpperCase()
  if (MUTATING.has(verb)) await ensureCsrf()

  let { response, aborted } = await send({ url, method: verb, body, params, signal, headers })
  if (aborted) return result({ aborted: true })
  if (!response) return result({ message: fallbackMessage(0), code: 'network' })

  if (response.status === 419) {
    await ensureCsrf(true)
    ;({ response, aborted } = await send({ url, method: verb, body, params, signal, headers }))
    if (aborted) return result({ aborted: true })
    if (!response) return result({ message: fallbackMessage(0), code: 'network' })
  }

  const envelope = await parse(response)
  const status = response.status

  if (response.ok && envelope?.success !== false) {
    return result({
      ok: true,
      status,
      data: envelope ? (envelope.data ?? null) : null,
      meta: envelope?.meta ?? null,
      message: envelope?.message || '',
    })
  }

  if (status === 401 && redirectOn401 && onUnauthorized) {
    try {
      onUnauthorized()
    } catch {
      /* never break the caller */
    }
  }

  // A gateway error without our envelope means the API itself is down (dev proxy / host rewrite).
  if (!envelope && (status === 502 || status === 503 || status === 504)) {
    return result({ status, message: fallbackMessage(0), code: 'network' })
  }

  return result({
    status,
    message: envelope?.message || fallbackMessage(status),
    code: envelope?.code || (status >= 500 ? 'server-error' : undefined),
    errors: normaliseErrors(envelope?.errors),
    data: envelope?.data ?? null,
  })
}
