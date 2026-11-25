import { describe, expect, it } from 'vitest'
import { describeNotification } from './notificationTypes'

describe('describeNotification', () => {
  it('maps a known type to its label, tone and in-app link', () => {
    const n = describeNotification({ type: 'high-similarity', data: { assignment_id: 4, course_code: 'SE-312', score: 72.34 } })
    expect(n).toMatchObject({ title: 'High similarity', tone: 'danger', body: 'SE-312 · 72.3% similarity', link: '/assignments/4/similarity' })
  })

  it('builds the receipt line for a submission', () => {
    const n = describeNotification({ type: 'submission-received', data: { receipt_code: 'AG-PSAG-W3A7', version_no: 2, assignment_id: 9 } })
    expect(n.body).toBe('Receipt AG-PSAG-W3A7 · version 2')
    expect(n.link).toBe('/assignments/9')
  })

  it('shows a released grade as "score / max points"', () => {
    const n = describeNotification({ type: 'grades-released', data: { course_code: 'CS-221', final_score: '18.00', max_points: '20.00', assignment_id: 2 } })
    expect(n.body).toBe('CS-221 · 18 / 20 points')
  })

  it('falls back to a generic notification for an unknown type, keeping the server title/body', () => {
    const n = describeNotification({ type: 'something-new', data: { title: 'Heads up', body: 'Maintenance tonight' } })
    expect(n).toMatchObject({ title: 'Heads up', tone: 'neutral', body: 'Maintenance tonight', link: null })
    expect(describeNotification(null)).toMatchObject({ title: 'Notification', body: null, link: null })
  })

  it('only follows same-app paths from data.url (no open redirect to another site)', () => {
    expect(describeNotification({ type: 'course-announcement', data: { url: '/courses/1/announcements' } }).link).toBe('/courses/1/announcements')
    expect(describeNotification({ type: 'something-new', data: { url: 'https://evil.example' } }).link).toBeNull()
    expect(describeNotification({ type: 'something-new', data: { url: '//evil.example' } }).link).toBeNull()
    expect(describeNotification({ type: 'course-announcement', data: { url: 'javascript:alert(1)', course_id: 3 } }).link).toBe('/courses/3/announcements')
  })
})
