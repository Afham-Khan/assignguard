import { describe, expect, it, vi } from 'vitest'
import { applyServerErrors } from './forms'

describe('applyServerErrors (422 → form fields)', () => {
  it('puts the first message of each field onto the form and focuses only the first field', () => {
    const setError = vi.fn()
    const applied = applyServerErrors(
      { errors: { email: ['The email has already been taken.', 'second'], password: ['Too short.'] } },
      setError,
    )
    expect(applied).toBe(true)
    expect(setError).toHaveBeenCalledWith('email', { type: 'server', message: 'The email has already been taken.' }, { shouldFocus: true })
    expect(setError).toHaveBeenCalledWith('password', { type: 'server', message: 'Too short.' }, { shouldFocus: false })
  })

  it('renames API fields to form fields', () => {
    const setError = vi.fn()
    applyServerErrors({ errors: { student_no: ['Taken.'] } }, setError, { map: { student_no: 'studentNo' } })
    expect(setError.mock.calls[0][0]).toBe('studentNo')
  })

  it('routes errors for fields not in the form to the fallback so they are never silently lost', () => {
    const setError = vi.fn()
    const applied = applyServerErrors({ errors: { join_code: ['Invalid code.'] } }, setError, { fields: ['email'], fallback: 'root.server' })
    expect(applied).toBe(true)
    expect(setError).toHaveBeenCalledWith('root.server', { type: 'server', message: 'Invalid code.' })
  })

  it('returns false (caller shows a toast) when nothing could be mapped', () => {
    const setError = vi.fn()
    expect(applyServerErrors({ message: 'Server error' }, setError)).toBe(false)
    expect(applyServerErrors({ errors: { other: ['x'] } }, setError, { fields: ['email'] })).toBe(false)
    expect(applyServerErrors(null, setError)).toBe(false)
    expect(setError).not.toHaveBeenCalled()
  })

  it('accepts a plain string message per field', () => {
    const setError = vi.fn()
    applyServerErrors({ errors: { title: 'Required.' } }, setError)
    expect(setError.mock.calls[0][1].message).toBe('Required.')
  })
})
