import { Bell, CalendarClock, FilePlus2, GraduationCap, Megaphone, ReceiptText, ShieldAlert } from 'lucide-react'
import { formatPercent, formatScore, formatShortDateTime } from '@/core/format'

/** Only same-app paths are followed (data.url comes from the API; never an absolute or protocol-relative URL). */
const appPath = (url) => (typeof url === 'string' && url.startsWith('/') && !url.startsWith('//') ? url : null)

const join = (...parts) => parts.filter(Boolean).join(' · ')

/**
 * type → icon, tone, fallback title, body line and target link, from each app/Notifications/* `toArray()` shape.
 * Bodies are rebuilt from the structured fields so dates read naturally (the API body embeds raw ISO strings).
 */
const TYPES = {
  'assignment-published': {
    icon: FilePlus2,
    tone: 'action',
    label: 'New assignment',
    body: (d) => join(d.course_code, d.due_at ? `Due ${formatShortDateTime(d.due_at)}` : null),
    link: (d) => (d.assignment_id ? `/assignments/${d.assignment_id}` : null),
  },
  'deadline-reminder': {
    icon: CalendarClock,
    tone: 'warning',
    label: 'Deadline reminder',
    body: (d) => join(d.course_code, d.due_at ? `Due ${formatShortDateTime(d.due_at)}` : null),
    link: (d) => (d.assignment_id ? `/assignments/${d.assignment_id}` : null),
  },
  'course-announcement': {
    icon: Megaphone,
    tone: 'info',
    label: 'Announcement',
    body: (d) => d.body,
    link: (d) => (d.course_id ? `/courses/${d.course_id}/announcements` : null),
  },
  'grades-released': {
    icon: GraduationCap,
    tone: 'success',
    label: 'Grade released',
    body: (d) => join(d.course_code, d.final_score !== undefined && d.final_score !== null ? `${formatScore(d.final_score, d.max_points)} points` : null),
    link: (d) => (d.assignment_id ? `/assignments/${d.assignment_id}` : null),
  },
  'high-similarity': {
    icon: ShieldAlert,
    tone: 'danger',
    label: 'High similarity',
    body: (d) => d.body || join(d.course_code, d.score !== undefined ? `${formatPercent(d.score)} similarity` : null),
    link: (d) => (d.assignment_id ? `/assignments/${d.assignment_id}/similarity` : null),
  },
  'submission-received': {
    icon: ReceiptText,
    tone: 'action',
    label: 'Submission received',
    body: (d) => join(d.receipt_code ? `Receipt ${d.receipt_code}` : null, d.version_no ? `version ${d.version_no}` : null),
    link: (d) => (d.assignment_id ? `/assignments/${d.assignment_id}` : null),
  },
}

const FALLBACK = { icon: Bell, tone: 'neutral', label: 'Notification', body: (d) => d.body, link: () => null }

/** { icon, tone, title, body, link } for one NotificationResource ({ id, type, data, read_at, created_at }). */
export function describeNotification(n) {
  const d = n?.data ?? {}
  const t = TYPES[n?.type] ?? FALLBACK
  return {
    icon: t.icon,
    tone: t.tone,
    title: d.title || t.label,
    body: t.body(d) || null,
    link: appPath(d.url) ?? t.link(d),
  }
}
