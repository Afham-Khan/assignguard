import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// http.js keeps CSRF state at module level, so each test gets a fresh copy.
let http
const fetchMock = vi.fn()

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const csrfOk = () => new Response(null, { status: 204 })

beforeEach(async () => {
  vi.resetModules()
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  http = await import('./http')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('apiRequest envelope normalisation (never throws)', () => {
  it('unwraps a success envelope into { ok, data, meta, message }', async () => {
    fetchMock.mockResolvedValueOnce(
      json(200, { success: true, message: '', data: [{ id: 1 }], meta: { current_page: 1, per_page: 25, total: 1, last_page: 1 } }),
    )
    const res = await http.apiRequest({ url: '/courses', params: { search: 'SE', page: 1, empty: '' } })
    expect(res).toMatchObject({ ok: true, status: 200, data: [{ id: 1 }], meta: { total: 1 } })
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('/api/v1/courses?search=SE&page=1')
    expect(init.credentials).toBe('include')
    expect(init.headers.get('Accept')).toBe('application/json')
  })

  it('returns field errors and the business code for a 422', async () => {
    fetchMock.mockResolvedValueOnce(csrfOk())
    fetchMock.mockResolvedValueOnce(
      json(422, { success: false, message: 'The title field is required.', code: 'validation', errors: { title: ['The title field is required.'] } }),
    )
    const res = await http.apiRequest({ url: '/courses', method: 'POST', body: { title: '' } })
    expect(res.ok).toBe(false)
    expect(res.status).toBe(422)
    expect(res.code).toBe('validation')
    expect(res.errors).toEqual({ title: ['The title field is required.'] })
    expect(res.message).toBe('The title field is required.')
  })

  it('fetches the Sanctum CSRF cookie once before the first mutating request', async () => {
    fetchMock.mockResolvedValueOnce(csrfOk()).mockResolvedValueOnce(json(200, { success: true, data: { id: 9 } }))
    await http.apiRequest({ url: '/auth/logout', method: 'POST' })
    expect(fetchMock.mock.calls[0][0]).toBe('/sanctum/csrf-cookie')
    expect(fetchMock.mock.calls[1][0]).toBe('/api/v1/auth/logout')
    expect(fetchMock.mock.calls[1][1].body).toBeUndefined()
  })

  it('calls the unauthorized hook on 401 (session expired → /login) unless the caller opts out', async () => {
    const onUnauthorized = vi.fn()
    http.setUnauthorizedHandler(onUnauthorized)
    fetchMock.mockResolvedValue(json(401, { success: false, message: 'Please sign in.', code: 'not-signed-in' }))

    const res = await http.apiRequest({ url: '/me/dashboard' })
    expect(res).toMatchObject({ ok: false, status: 401, code: 'not-signed-in' })
    expect(onUnauthorized).toHaveBeenCalledTimes(1)

    await http.apiRequest({ url: '/auth/me', redirectOn401: false })
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
  })

  it('refreshes the CSRF cookie and retries exactly once on 419', async () => {
    fetchMock
      .mockResolvedValueOnce(csrfOk())
      .mockResolvedValueOnce(json(419, { success: false, message: 'CSRF token mismatch.', code: 'csrf-mismatch' }))
      .mockResolvedValueOnce(csrfOk())
      .mockResolvedValueOnce(json(200, { success: true, message: 'Saved.', data: { id: 1 } }))
    const res = await http.apiRequest({ url: '/courses/1', method: 'PUT', body: { title: 'x' } })
    expect(res).toMatchObject({ ok: true, message: 'Saved.', data: { id: 1 } })
    expect(fetchMock.mock.calls.map((c) => c[0])).toEqual(['/sanctum/csrf-cookie', '/api/v1/courses/1', '/sanctum/csrf-cookie', '/api/v1/courses/1'])
  })

  it('does not loop when the retry after 419 fails again', async () => {
    fetchMock.mockResolvedValueOnce(csrfOk())
    fetchMock.mockResolvedValue(json(419, { success: false, message: 'CSRF token mismatch.', code: 'csrf-mismatch' }))
    const res = await http.apiRequest({ url: '/courses/1', method: 'PUT', body: {} })
    expect(res).toMatchObject({ ok: false, status: 419, code: 'csrf-mismatch' })
    expect(fetchMock.mock.calls.filter((c) => c[0] === '/api/v1/courses/1')).toHaveLength(2)
  })

  it('maps a network failure to code "network" with a friendly message', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    const res = await http.apiRequest({ url: '/courses' })
    expect(res).toMatchObject({ ok: false, status: 0, code: 'network' })
    expect(res.message).toMatch(/can't reach assignguard/i)
  })

  it('treats a gateway error without our envelope (API down behind the proxy) as a network error', async () => {
    fetchMock.mockResolvedValueOnce(new Response('Bad gateway', { status: 502, headers: { 'content-type': 'text/html' } }))
    const res = await http.apiRequest({ url: '/courses' })
    expect(res).toMatchObject({ ok: false, status: 502, code: 'network' })
  })

  it('reports an aborted request as aborted, not as an error', async () => {
    fetchMock.mockRejectedValueOnce(new DOMException('aborted', 'AbortError'))
    const res = await http.apiRequest({ url: '/courses' })
    expect(res).toMatchObject({ ok: false, aborted: true })
  })

  it('falls back to a status-based message and server-error code on a bare 500', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 500 }))
    const res = await http.apiRequest({ url: '/courses' })
    expect(res).toMatchObject({ ok: false, status: 500, code: 'server-error' })
    expect(res.message).toMatch(/on our side/)
  })

  it('sends FormData uploads untouched (browser sets the multipart boundary)', async () => {
    fetchMock.mockResolvedValueOnce(csrfOk()).mockResolvedValueOnce(json(201, { success: true, data: {} }))
    const form = new FormData()
    form.append('note', 'v1')
    await http.apiRequest({ url: '/assignments/3/submit', method: 'POST', body: form })
    const init = fetchMock.mock.calls[1][1]
    expect(init.body).toBe(form)
    expect(init.headers.has('Content-Type')).toBe(false)
  })
})

describe('buildUrl / toQuery', () => {
  it('encodes arrays as key[] and booleans as 1/0, skipping empty values', () => {
    expect(http.toQuery({ status: ['submitted', 'graded'], flagged: true, late: false, search: null })).toBe(
      '?status%5B%5D=submitted&status%5B%5D=graded&flagged=1&late=0',
    )
  })

  it('prefixes /api/v1 but leaves /sanctum and absolute URLs alone', () => {
    expect(http.toApiPath('courses')).toBe('/api/v1/courses')
    expect(http.toApiPath('/sanctum/csrf-cookie')).toBe('/sanctum/csrf-cookie')
    expect(http.buildUrl('/x?a=1', { b: 2 })).toBe('/api/v1/x?a=1&b=2')
  })
})
