import { describe, expect, it } from 'vitest'
import { actionPhrase, actionTone, describeEvent, subjectLabel, subjectLink } from './auditActions'

describe('audit log phrasing', () => {
  it('reads known actions as a sentence after the actor', () => {
    expect(describeEvent({ action: 'grade.released', actor: { name: 'Dr. Sana Malik' } })).toBe('Dr. Sana Malik released a grade')
  })

  it('humanises an unknown action instead of hiding it (new backend events still show)', () => {
    expect(actionPhrase('submission.version_replaced')).toBe('submission version replaced')
  })

  it('names a missing actor "Someone" for failed sign-ins and "System" otherwise', () => {
    expect(describeEvent({ action: 'auth.login_failed', actor: null })).toBe('Someone failed to sign in')
    expect(describeEvent({ action: 'assignment.closed' })).toBe('System closed an assignment')
  })

  it('adds useful detail from meta', () => {
    expect(describeEvent({ action: 'grade.released_bulk', actor: { name: 'T' }, meta: { count: 5 } })).toBe('T released 5 grades')
    expect(describeEvent({ action: 'course.created', actor: { name: 'T' }, meta: { code: 'SE-312' } })).toBe('T created a course (SE-312)')
    expect(describeEvent({ action: 'similarity.reviewed', actor: { name: 'T' }, meta: { to: 'confirmed' } })).toBe('T reviewed a similarity match · confirmed')
    expect(describeEvent({ action: 'course.created', actor: { name: 'T' }, meta: [] })).toBe('T created a course')
  })

  it('flags risky actions with a tone', () => {
    expect(actionTone('auth.login_failed')).toBe('danger')
    expect(actionTone('user.deactivated')).toBe('danger')
    expect(actionTone('grade.updated_after_release')).toBe('warning')
    expect(actionTone('grade.released')).toBe('neutral')
  })

  it('links subjects to in-app screens and nothing else', () => {
    expect(subjectLink('Submission', 7)).toBe('/submissions/7/grade')
    expect(subjectLink('SimilarityMatch', 3)).toBe('/similarity/3')
    expect(subjectLink('Setting', 1)).toBeNull()
    expect(subjectLink('Course', null)).toBeNull()
    expect(subjectLabel('SimilarityMatch')).toBe('Similarity match')
  })
})
