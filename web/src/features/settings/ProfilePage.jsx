import { zodResolver } from '@hookform/resolvers/zod'
import { Building2, Lock, Mail, UserRound } from 'lucide-react'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { isStudent, useMe } from '@/core/auth'
import { formatDate } from '@/core/format'
import { applyServerErrors } from '@/core/forms'
import { Avatar } from '@/shared/ui/Avatar'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Card, CardFooter } from '@/shared/ui/Card'
import { Input } from '@/shared/ui/Input'
import { SettingsLayout, SettingsSection } from './components/SettingsLayout'
import { useUpdateProfile } from './hooks/useAccount'

const ROLE = { admin: { label: 'Admin', tone: 'danger' }, teacher: { label: 'Teacher', tone: 'action' }, student: { label: 'Student', tone: 'info' } }

const schema = z.object({
  name: z.string().trim().min(2, 'Enter your full name.').max(120, 'Keep it under 120 characters.'),
  email: z.string().trim().min(1, 'Enter your email.').email('Enter a valid email address.').max(190, 'Keep it under 190 characters.'),
  department: z.string().trim().max(120, 'Keep it under 120 characters.'),
})

const toForm = (user) => ({ name: user?.name ?? '', email: user?.email ?? '', department: user?.department ?? '' })

export default function ProfilePage() {
  const { user } = useMe()
  const update = useUpdateProfile()
  const student = isStudent(user)
  const role = ROLE[user?.role]
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm({ resolver: zodResolver(schema), defaultValues: toForm(user) })

  useEffect(() => {
    if (user) reset(toForm(user), { keepDirtyValues: true })
  }, [user, reset])

  const onSubmit = handleSubmit(async (values) => {
    try {
      const saved = await update.mutateAsync({ name: values.name, email: values.email.toLowerCase(), department: values.department || null })
      reset(toForm(saved ?? values))
      toast.success('Profile updated')
    } catch (err) {
      if (err.status === 422 && applyServerErrors(err, setError, { fields: ['name', 'email', 'department'] })) return
      toast.error("Couldn't save your profile", { description: err.message })
    }
  })

  return (
    <SettingsLayout>
      <SettingsSection title="Personal details" description="Your name and email appear to teachers, on receipts and in course rosters.">
        <Card as="div">
          <div className="flex items-center gap-4 border-b border-line px-5 py-4">
            <Avatar name={user?.name} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate font-display text-base font-semibold text-ink">{user?.name}</p>
                {role ? (
                  <Badge tone={role.tone} size="sm">
                    {role.label}
                  </Badge>
                ) : null}
              </div>
              <p className="mt-0.5 text-13 text-ink-muted">Member since {formatDate(user?.created_at, 'MMMM yyyy')}</p>
            </div>
          </div>
          <form onSubmit={onSubmit} noValidate>
            <div className="grid gap-5 px-5 py-5 sm:grid-cols-2">
              <Input label="Full name" icon={UserRound} autoComplete="name" error={errors.name?.message} containerClassName="sm:col-span-2" {...register('name')} />
              <Input
                label="Email"
                type="email"
                icon={Mail}
                autoComplete="email"
                inputMode="email"
                error={errors.email?.message}
                containerClassName="sm:col-span-2"
                {...register('email')}
              />
              {student ? (
                <Input
                  label="Student number"
                  icon={Lock}
                  value={user?.student_no ?? '—'}
                  readOnly
                  disabled
                  hint="Set when you registered. Ask an administrator to correct it."
                  className="font-mono text-13"
                />
              ) : null}
              <Input
                label="Department"
                icon={Building2}
                autoComplete="organization-title"
                placeholder="e.g. Software Engineering"
                error={errors.department?.message}
                hint="Optional"
                containerClassName={student ? undefined : 'sm:col-span-2'}
                {...register('department')}
              />
            </div>
            <CardFooter className="rounded-b-xl bg-surface-sunk">
              <Button variant="ghost" disabled={!isDirty || update.isPending} onClick={() => reset(toForm(user))}>
                Discard
              </Button>
              <Button type="submit" loading={update.isPending} disabled={!isDirty}>
                Save changes
              </Button>
            </CardFooter>
          </form>
        </Card>
      </SettingsSection>
    </SettingsLayout>
  )
}
