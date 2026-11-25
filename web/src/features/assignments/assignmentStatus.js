import { dueLabel, formatDate, formatPercent, formatScore, toDate } from '@/core/format'

const pct = (score, max) => (Number(max) > 0 && score !== null && score !== undefined ? (Number(score) / Number(max)) * 100 : null)

/**
 * What a student should read about one assignment + their submission.
 * → { key, label, tone, score?, percent? }  keys: graded · late · submitted · not_submitted · missing
 */
export function studentStatus(assignment, submission = assignment?.my_submission) {
  const submitted = Boolean(submission && submission.attempts > 0)
  const grade = submission?.is_released ? submission.grade : null
  if (submitted && grade && grade.final_score !== null && grade.final_score !== undefined) {
    return {
      key: 'graded',
      label: `Graded · ${formatScore(grade.final_score, assignment.max_points)}`,
      tone: 'success',
      score: grade.final_score,
      percent: pct(grade.final_score, assignment.max_points),
    }
  }
  if (submitted && submission.is_late) return { key: 'late', label: 'Submitted late', tone: 'warning' }
  if (submitted) return { key: 'submitted', label: 'Submitted', tone: 'info' }
  if (assignment?.is_open) return { key: 'not_submitted', label: 'Not submitted', tone: 'neutral' }
  return { key: 'missing', label: 'Missing', tone: 'danger' }
}

/** Upcoming (before due) · late (past due, late window still open) · closed (no longer accepting). */
export function studentGroup(a, now = new Date()) {
  const due = toDate(a.due_at)
  if (a.is_open && (!due || due > now)) return 'upcoming'
  if (a.is_open) return 'late'
  return 'closed'
}

/** Deadline phrase that knows about the late window. → { text, tone } */
export function deadlineFor(a, now = new Date()) {
  const due = toDate(a.due_at)
  const closes = toDate(a.closes_at ?? a.late_until ?? a.due_at)
  if (!due) return { text: 'No due date', tone: 'neutral' }
  if (due > now) return dueLabel(a.due_at, now)
  if (a.is_open && closes && closes > now) {
    const d = dueLabel(closes.toISOString(), now)
    return { text: d.text.replace('Due in', 'Late window closes in'), tone: 'warning' }
  }
  return { text: `Closed ${formatDate(closes ?? due, 'd MMM')}`, tone: 'neutral' }
}

/** "Late until 30 Nov, 23:59, −10% per day" · "Late until 30 Nov, no penalty" · "No late submissions". */
export function latePolicyText(a) {
  if (!a?.late_until) return 'No late submissions after the due date.'
  const until = formatDate(a.late_until, 'd MMM, HH:mm')
  const p = Number(a.late_penalty_per_day) || 0
  return p > 0 ? `Late until ${until}, −${formatPercent(p)} per day late.` : `Late until ${until}, no penalty.`
}

/** Plain-language reason a student cannot submit (my-submission `blocked_reason`). */
export const BLOCKED = {
  'not-open': { title: 'Not open for submissions', text: 'Your teacher has not opened this assignment yet, or it was closed.' },
  'deadline-passed': { title: 'Submissions are closed', text: 'The deadline (and any late window) has passed, so new versions are no longer accepted.' },
  'already-graded': { title: 'Already graded', text: 'Your teacher has graded this submission, so a new version cannot replace it.' },
  'attempts-exhausted': { title: 'No attempts left', text: 'You have used every attempt for this assignment. Your latest version is the one that will be graded.' },
}

export const percentOf = pct

/** Staff-facing status key: published-but-not-yet-visible reads as "scheduled". */
export const assignmentStatusKey = (a) => (a.is_scheduled ? 'scheduled' : a.status)
