import { Badge } from '@/shared/ui'

export const ROLES = {
  student: { label: 'Student', tone: 'info' },
  teacher: { label: 'Teacher', tone: 'action' },
  admin: { label: 'Admin', tone: 'danger' },
}

export const ROLE_OPTIONS = [
  { value: 'student', label: 'Student' },
  { value: 'teacher', label: 'Teacher' },
  { value: 'admin', label: 'Admin' },
]

export function RoleBadge({ role, size = 'sm' }) {
  const r = ROLES[role] ?? { label: role ?? '—', tone: 'neutral' }
  return (
    <Badge tone={r.tone} size={size}>
      {r.label}
    </Badge>
  )
}
