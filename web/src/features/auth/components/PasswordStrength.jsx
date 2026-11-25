import { cn } from '@/shared/lib/cn'

/** 0–4 from length and variety. A hint, not a rule: the server enforces the real policy. */
const passwordScore = (pw = '') => {
  if (!pw) return 0
  let s = 0
  if (pw.length >= 8) s++
  if (pw.length >= 12) s++
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++
  else if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) s += 0.5
  return Math.min(4, Math.floor(s))
}

const LEVELS = [
  { label: 'Too short', tone: 'bg-danger', text: 'text-danger' },
  { label: 'Weak', tone: 'bg-danger', text: 'text-danger' },
  { label: 'Fair', tone: 'bg-warning', text: 'text-warning' },
  { label: 'Good', tone: 'bg-success', text: 'text-success' },
  { label: 'Strong', tone: 'bg-success', text: 'text-success' },
]

export function PasswordStrength({ password, id }) {
  if (!password) return <p id={id} className="text-13 text-ink-subtle">At least 8 characters. Longer is stronger.</p>
  const score = password.length < 8 ? 0 : Math.max(1, passwordScore(password))
  const level = LEVELS[score]
  return (
    <div id={id} className="flex items-center gap-3" aria-live="polite">
      <div className="grid flex-1 grid-cols-4 gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={cn('h-1 rounded-full transition-colors duration-150', i <= score ? level.tone : 'bg-surface-hover')} />
        ))}
      </div>
      <span className={cn('w-16 text-right text-xs font-medium', level.text)}>{level.label}</span>
    </div>
  )
}
