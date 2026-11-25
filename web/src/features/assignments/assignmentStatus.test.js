import { describe, expect, it } from 'vitest'
import { deadlineFor, latePolicyText, studentGroup, studentStatus } from './assignmentStatus'

const NOW = new Date(2026, 10, 24, 12, 0, 0)
const H = 3_600_000
const at = (ms) => new Date(NOW.getTime() + ms).toISOString()

describe('studentStatus', () => {
  const a = { max_points: '20.00', is_open: true }

  it('only shows a grade once it is released', () => {
    const hidden = { attempts: 1, is_released: false, grade: { final_score: '18.00' } }
    expect(studentStatus(a, hidden).key).toBe('submitted')
    const released = { attempts: 1, is_released: true, grade: { final_score: '18.00' } }
    expect(studentStatus(a, released)).toMatchObject({ key: 'graded', label: 'Graded · 18 / 20', percent: 90 })
  })

  it('distinguishes late, not submitted (still open) and missing (closed)', () => {
    expect(studentStatus(a, { attempts: 1, is_late: true }).key).toBe('late')
    expect(studentStatus(a, null).key).toBe('not_submitted')
    expect(studentStatus({ ...a, is_open: false }, { attempts: 0 }).key).toBe('missing')
  })
})

describe('studentGroup / deadlineFor (late window)', () => {
  it('puts a past-due assignment with an open late window in "late" and says when the window closes', () => {
    const a2 = { is_open: true, due_at: at(-24 * H), late_until: at(48 * H) }
    expect(studentGroup(a2, NOW)).toBe('late')
    expect(deadlineFor(a2, NOW)).toEqual({ text: 'Late window closes in 2 days', tone: 'warning' })
  })

  it('treats a past-due assignment without a late window as closed', () => {
    const a = { is_open: false, due_at: at(-24 * H) }
    expect(studentGroup(a, NOW)).toBe('closed')
    expect(deadlineFor(a, NOW).text).toMatch(/^Closed /)
  })

  it('shows the normal countdown before the due date', () => {
    const a = { is_open: true, due_at: at(7 * 24 * H) }
    expect(studentGroup(a, NOW)).toBe('upcoming')
    expect(deadlineFor(a, NOW)).toEqual({ text: 'Due in 7 days', tone: 'neutral' })
  })
})

describe('latePolicyText', () => {
  it('states the penalty rate in plain words', () => {
    expect(latePolicyText({ late_until: '2026-11-30T23:59:00', late_penalty_per_day: '10.00' })).toBe('Late until 30 Nov, 23:59, −10% per day late.')
    expect(latePolicyText({ late_until: '2026-11-30T23:59:00', late_penalty_per_day: 0 })).toBe('Late until 30 Nov, 23:59, no penalty.')
    expect(latePolicyText({})).toBe('No late submissions after the due date.')
  })
})
