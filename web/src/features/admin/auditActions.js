/**
 * Audit actions in words. `phrase` follows the actor's name ("Dr. Sana Malik released a grade").
 * Unknown actions fall back to the raw key, humanised.
 */
const PHRASES = {
  'auth.login': 'signed in',
  'auth.login_failed': 'failed to sign in',
  'auth.logout': 'signed out',
  'auth.registered': 'registered an account',
  'auth.password_changed': 'changed their password',
  'auth.password_reset': 'reset their password',
  'auth.password_reset_requested': 'asked for a password reset link',
  'auth.session_revoked': 'signed out another session',
  'auth.sessions_revoked': 'signed out all other sessions',
  'profile.updated': 'updated their profile',
  'course.created': 'created a course',
  'course.updated': 'updated a course',
  'course.archived': 'archived a course',
  'course.unarchived': 'restored a course',
  'course.join_code_regenerated': 'regenerated a join code',
  'course.join_enabled': 'opened joining by code',
  'course.join_disabled': 'closed joining by code',
  'course.joined': 'joined a course',
  'course.student_removed': 'removed a student from a course',
  'course.students_added': 'added students to a course',
  'course.students_imported': 'imported students into a course',
  'announcement.created': 'posted an announcement',
  'announcement.updated': 'edited an announcement',
  'announcement.deleted': 'deleted an announcement',
  'assignment.created': 'created an assignment',
  'assignment.updated': 'updated an assignment',
  'assignment.published': 'published an assignment',
  'assignment.announced': 'announced an assignment',
  'assignment.closed': 'closed an assignment',
  'assignment.reopened': 'reopened an assignment',
  'assignment.duplicated': 'duplicated an assignment',
  'assignment.deleted': 'deleted an assignment',
  'assignment.rubric_updated': 'updated a rubric',
  'assignment.file_uploaded': 'attached a file to an assignment',
  'assignment.file_deleted': 'removed a file from an assignment',
  'submission.created': 'submitted work',
  'grade.saved': 'saved a grade',
  'grade.updated_after_release': 'changed a released grade',
  'grade.released': 'released a grade',
  'grade.released_bulk': 'released grades',
  'gradebook.exported': 'exported a gradebook',
  'similarity.reviewed': 'reviewed a similarity match',
  'similarity.recheck_requested': 'asked for a similarity re-check',
  'reference.uploaded': 'added a reference document',
  'reference.deleted': 'removed a reference document',
  'ai.feedback_drafted': 'drafted feedback with AI',
  'user.created': 'created an account',
  'user.updated': 'updated an account',
  'user.activated': 'reactivated an account',
  'user.deactivated': 'deactivated an account',
  'user.password_reset_sent': 'sent a password reset link',
  'user.imported': 'imported users from CSV',
  'settings.updated': 'changed platform settings',
}

/** Filter groups → the action prefix the API matches with LIKE 'prefix%'. */
export const ACTION_GROUPS = [
  { value: 'auth.', label: 'Sign-in & security' },
  { value: 'course.', label: 'Courses' },
  { value: 'announcement.', label: 'Announcements' },
  { value: 'assignment.', label: 'Assignments' },
  { value: 'submission.', label: 'Submissions' },
  { value: 'grade', label: 'Grading' },
  { value: 'similarity.', label: 'Similarity' },
  { value: 'ai.', label: 'AI drafts' },
  { value: 'user.', label: 'Users' },
  { value: 'settings.', label: 'Settings' },
]

const TONES = { deactivated: 'danger', login_failed: 'danger', deleted: 'danger', archived: 'warning', updated_after_release: 'warning' }

const humanise = (action = '') => action.replace(/[._]+/g, ' ').trim()

export const actionPhrase = (action) => PHRASES[action] ?? humanise(action)

/** Tone for a small marker next to an event: risky actions stand out, everything else stays neutral. */
export const actionTone = (action = '') => TONES[action.split('.').slice(1).join('.')] ?? 'neutral'

/** "Dr. Sana Malik released a grade" — a missing actor is the system or an unknown visitor. */
export const describeEvent = (event) => {
  const who = event.actor?.name ?? (event.action === 'auth.login_failed' ? 'Someone' : 'System')
  let text = `${who} ${actionPhrase(event.action)}`
  const m = event.meta && !Array.isArray(event.meta) ? event.meta : {}
  if (event.action === 'grade.released_bulk' && m.count) text = `${who} released ${m.count} grades`
  if (event.action === 'course.created' && m.code) text += ` (${m.code})`
  if (event.action === 'user.imported' && m.created !== undefined) text += ` · ${m.created} created`
  if (event.action === 'similarity.reviewed' && m.to) text += ` · ${m.to}`
  return text
}

/** In-app link for an event's subject where one makes sense (admin can open these screens). */
export const subjectLink = (type, id) => {
  if (!type || !id) return null
  switch (type) {
    case 'Course':
      return `/courses/${id}`
    case 'Assignment':
      return `/assignments/${id}`
    case 'Submission':
      return `/submissions/${id}/grade`
    case 'SimilarityMatch':
      return `/similarity/${id}`
    case 'User':
      return `/admin/users?user=${id}`
    default:
      return null
  }
}

/** "SimilarityMatch" → "Similarity match" */
export const subjectLabel = (type) => (type ? type.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^(\w)(.*)$/, (_, a, b) => a + b.toLowerCase()) : '—')
