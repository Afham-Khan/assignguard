/**
 * Map a 422 response (or ApiError) back onto react-hook-form fields.
 *   const res = await apiRequest({ url: '/courses', method: 'POST', body })
 *   if (!res.ok && !applyServerErrors(res, setError)) toast.error(res.message)
 * Returns true when at least one field got an error (then the form shows it; no toast needed).
 * `map` renames API fields to form fields: { student_no: 'studentNo' }. Fields not in the form can go to `fallback`
 * (e.g. 'root.server') so they still show.
 */
export function applyServerErrors(res, setError, { map = {}, fields, fallback } = {}) {
  const errors = res?.errors
  if (!errors || typeof errors !== 'object') return false
  let applied = false
  let first = true
  Object.entries(errors).forEach(([key, messages]) => {
    const name = map[key] ?? key
    const message = Array.isArray(messages) ? messages[0] : String(messages)
    if (fields && !fields.includes(name)) {
      if (fallback) {
        setError(fallback, { type: 'server', message })
        applied = true
      }
      return
    }
    setError(name, { type: 'server', message }, { shouldFocus: first })
    first = false
    applied = true
  })
  return applied
}
