import { differenceInCalendarDays, format, formatDistanceToNowStrict, isValid, parseISO } from 'date-fns'

/** Parse ISO-8601 only (Safari-safe). Date objects pass through. Returns null when unusable. */
export const toDate = (value) => {
  if (!value) return null
  if (value instanceof Date) return isValid(value) ? value : null
  if (typeof value !== 'string') return null
  const d = parseISO(value)
  return isValid(d) ? d : null
}

/** "24 Nov 2026" */
export const formatDate = (value, pattern = 'd MMM yyyy') => {
  const d = toDate(value)
  return d ? format(d, pattern) : '—'
}

/** "24 Nov 2026, 14:05" */
export const formatDateTime = (value) => formatDate(value, 'd MMM yyyy, HH:mm')

/** "Tue 24 Nov, 14:05" — short, for this term's deadlines. */
export const formatShortDateTime = (value) => formatDate(value, 'EEE d MMM, HH:mm')

/** "3 min ago" · "in 2 days" · "just now" */
export const formatRelative = (value, now = new Date()) => {
  const d = toDate(value)
  if (!d) return '—'
  if (Math.abs(now.getTime() - d.getTime()) < 45_000) return 'just now'
  return formatDistanceToNowStrict(d, { addSuffix: true })
}

/**
 * "Today, 14:05" · "Yesterday, 09:10" · "24 Nov 2026". Mid-sentence ("Due …", "Submitted …") pass
 * `{ inline: true }` for sentence case: "Due yesterday, 23:59".
 */
export const formatSmartDate = (value, now = new Date(), { inline = false } = {}) => {
  const d = toDate(value)
  if (!d) return '—'
  const days = differenceInCalendarDays(now, d)
  const word = (w) => (inline ? w.toLowerCase() : w)
  if (days === 0) return `${word('Today')}, ${format(d, 'HH:mm')}`
  if (days === 1) return `${word('Yesterday')}, ${format(d, 'HH:mm')}`
  if (days === -1) return `${word('Tomorrow')}, ${format(d, 'HH:mm')}`
  return format(d, d.getFullYear() === now.getFullYear() ? 'd MMM, HH:mm' : 'd MMM yyyy')
}

const span = (ms) => {
  const min = Math.round(ms / 60_000)
  if (min < 60) return `${Math.max(1, min)} min`
  const h = Math.round(min / 60)
  if (h < 48) return `${h} h`
  const d = Math.round(h / 24)
  return `${d} ${d === 1 ? 'day' : 'days'}`
}

/**
 * Deadline phrasing with a tone for StatusPill/Badge:
 *   { text: 'Due in 3 days', tone: 'neutral' } · 'Due in 5 h' (warning, < 24 h) · 'Overdue by 2 h' (danger)
 * `closed` (submitted / graded) answers the plain date instead.
 */
export const dueLabel = (dueAt, now = new Date()) => {
  const d = toDate(dueAt)
  if (!d) return { text: 'No due date', tone: 'neutral' }
  const diff = d.getTime() - now.getTime()
  if (diff < 0) return { text: `Overdue by ${span(-diff)}`, tone: 'danger' }
  if (diff < 60_000) return { text: 'Due now', tone: 'danger' }
  return { text: `Due in ${span(diff)}`, tone: diff < 24 * 3_600_000 ? 'warning' : diff < 72 * 3_600_000 ? 'info' : 'neutral' }
}

/** 1536 → "1.5 KB" */
export const formatFileSize = (bytes) => {
  const n = Number(bytes)
  if (!Number.isFinite(n) || n < 0) return '—'
  if (n < 1024) return `${n} B`
  const units = ['KB', 'MB', 'GB']
  let v = n / 1024
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i += 1
  }
  return `${v >= 100 ? Math.round(v) : v.toFixed(1).replace(/\.0$/, '')} ${units[i]}`
}

const nf = new Intl.NumberFormat('en')
export const formatCount = (n) => (Number.isFinite(Number(n)) ? nf.format(Number(n)) : '—')

/** Decimal score with up to 2 places: 18.5 → "18.5"; with max → "18.5 / 20". */
export const formatScore = (score, max) => {
  if (score === null || score === undefined || score === '') return '—'
  const s = Number(score)
  if (!Number.isFinite(s)) return '—'
  const txt = (Math.round(s * 100) / 100).toString()
  if (max === undefined || max === null) return txt
  return `${txt} / ${(Math.round(Number(max) * 100) / 100).toString()}`
}

/** 42.456 → "42.5%" */
export const formatPercent = (value, decimals = 1) => {
  if (value === null || value === undefined || value === '') return '—'
  const n = Number(value)
  return Number.isFinite(n) ? `${n.toFixed(decimals).replace(/\.0+$/, '')}%` : '—'
}

/** "Ayesha Khan" → "AK" · "Dr. Imran Malik" → "IM" (titles skipped, first + last word). */
export const initials = (name = '') => {
  const words = String(name ?? '')
    .trim()
    .split(/\s+/)
    .filter((w) => w && !/\.$/.test(w))
  if (!words.length) return '?'
  const picked = words.length > 1 ? [words[0], words[words.length - 1]] : [words[0]]
  return picked.map((w) => w[0].toUpperCase()).join('')
}
