import { zodResolver } from '@hookform/resolvers/zod'
import { Info, LogOut, Monitor, MonitorSmartphone, Smartphone, Tablet } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { errorMessage } from '@/core/query'
import { formatDateTime, formatRelative } from '@/core/format'
import { applyServerErrors } from '@/core/forms'
import { PasswordStrength } from '@/features/auth/components/PasswordStrength'
import { staggerStyle } from '@/shared/motion'
import { Badge } from '@/shared/ui/Badge'
import { Button } from '@/shared/ui/Button'
import { Card, CardFooter, CardHeader } from '@/shared/ui/Card'
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog'
import { EmptyState } from '@/shared/ui/EmptyState'
import { ErrorState } from '@/shared/ui/ErrorState'
import { IconTile } from '@/shared/ui/IconTile'
import { PasswordInput } from '@/shared/ui/Input'
import { Skeleton } from '@/shared/ui/Skeleton'
import { SettingsLayout, SettingsSection } from './components/SettingsLayout'
import { useChangePassword, useRevokeOtherSessions, useRevokeSession, useSessions } from './hooks/useAccount'

const schema = z
  .object({
    current_password: z.string().min(1, 'Enter your current password.'),
    password: z.string().min(8, 'Use at least 8 characters.'),
    password_confirmation: z.string().min(1, 'Repeat your new password.'),
  })
  .refine((v) => v.password === v.password_confirmation, { path: ['password_confirmation'], message: "Passwords don't match." })
  .refine((v) => !v.current_password || v.password !== v.current_password, { path: ['password'], message: 'Choose a password different from your current one.' })

const EMPTY = { current_password: '', password: '', password_confirmation: '' }

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

function PasswordCard() {
  const change = useChangePassword()
  const {
    register,
    handleSubmit,
    watch,
    reset,
    setError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(schema), defaultValues: EMPTY })
  const password = watch('password')

  const onSubmit = handleSubmit(async (values) => {
    try {
      const res = await change.mutateAsync(values)
      reset(EMPTY)
      const n = Number(res?.sessions_revoked) || 0
      toast.success('Password changed', { description: n ? `Signed out of ${plural(n, 'other session')}.` : 'No other devices were signed in.' })
    } catch (err) {
      if (err.status === 422 && applyServerErrors(err, setError, { fields: Object.keys(EMPTY) })) return
      toast.error("Couldn't change your password", { description: err.message })
    }
  })

  return (
    <Card as="div">
      <form onSubmit={onSubmit} noValidate>
        <div className="flex flex-col gap-5 px-5 py-5">
          <PasswordInput label="Current password" autoComplete="current-password" error={errors.current_password?.message} {...register('current_password')} />
          <div className="flex flex-col gap-2">
            <PasswordInput label="New password" autoComplete="new-password" error={errors.password?.message} {...register('password')} />
            {errors.password ? null : <PasswordStrength password={password} />}
          </div>
          <PasswordInput label="Confirm new password" autoComplete="new-password" error={errors.password_confirmation?.message} {...register('password_confirmation')} />
        </div>
        <CardFooter className="flex-wrap justify-between rounded-b-xl bg-surface-sunk">
          <p className="flex min-w-0 flex-1 items-start gap-2 text-13 text-ink-muted">
            <Info className="mt-px size-4 shrink-0 text-ink-subtle" aria-hidden="true" />
            <span>Changing it signs you out on every other device.</span>
          </p>
          <Button type="submit" loading={change.isPending} className="max-sm:w-full">
            Update password
          </Button>
        </CardFooter>
      </form>
    </Card>
  )
}

const DEVICE_ICON = { mobile: Smartphone, tablet: Tablet, desktop: Monitor }

function SessionRow({ session, index, onRevoke, revoking }) {
  return (
    <li style={staggerStyle(index)} className="flex animate-rise-in flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
      <IconTile icon={DEVICE_ICON[session.device] ?? Monitor} tone={session.is_current ? 'action' : 'neutral'} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-sm font-medium text-ink">{session.label || `${session.browser} on ${session.os}`}</p>
          {session.is_current ? (
            <Badge tone="success" size="sm">
              This device
            </Badge>
          ) : null}
        </div>
        <p className="mt-0.5 text-13 text-ink-muted">
          <span className="font-mono text-xs">{session.ip_address || 'Unknown IP'}</span>
          <span aria-hidden="true" className="mx-1.5 text-ink-subtle">
            ·
          </span>
          {session.is_current ? (
            'Active now'
          ) : (
            <time dateTime={session.last_activity} title={formatDateTime(session.last_activity)}>
              Last active {formatRelative(session.last_activity)}
            </time>
          )}
        </p>
      </div>
      {session.is_current ? null : (
        <div className="max-sm:w-full max-sm:pl-14">
          <Button variant="secondary" size="sm" icon={LogOut} loading={revoking} onClick={() => onRevoke(session)} aria-label={`Sign out ${session.label}`}>
            Sign out
          </Button>
        </div>
      )}
    </li>
  )
}

function SessionsSkeleton() {
  return (
    <ul role="status" aria-label="Loading sessions" className="divide-y divide-line">
      {[0, 1, 2].map((i) => (
        <li key={i} className="flex items-center gap-4 px-5 py-4">
          <Skeleton className="size-10 rounded-lg" />
          <div className="flex-1">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="mt-2 h-3 w-56 max-w-full" />
          </div>
          <Skeleton className="hidden h-8 w-24 sm:block" />
        </li>
      ))}
    </ul>
  )
}

function SessionsCard() {
  const sessions = useSessions()
  const revoke = useRevokeSession()
  const revokeOthers = useRevokeOtherSessions()
  const [confirm, setConfirm] = useState(false)
  const list = sessions.data ?? []
  const others = list.filter((s) => !s.is_current).length

  const onRevoke = (session) =>
    revoke.mutate(session.id, {
      onSuccess: () => toast.success('Session signed out', { description: session.label }),
      onError: (err) => toast.error("Couldn't sign out that session", { description: err.message }),
    })

  const onRevokeOthers = () =>
    revokeOthers.mutate(undefined, {
      onSuccess: (res) => {
        setConfirm(false)
        const n = Number(res?.sessions_revoked) || 0
        toast.success('Signed out of other sessions', { description: n ? `${plural(n, 'session')} ended.` : undefined })
      },
      onError: (err) => toast.error("Couldn't sign out other sessions", { description: err.message }),
    })

  return (
    <Card as="div">
      <CardHeader
        title="Active sessions"
        description={sessions.isSuccess ? `${plural(list.length, 'device')} signed in` : 'Devices signed in to your account'}
        actions={
          others ? (
            <Button variant="danger-soft" size="sm" icon={LogOut} onClick={() => setConfirm(true)} aria-label="Sign out all other sessions">
              <span className="sm:hidden">Sign out others</span>
              <span className="max-sm:hidden">Sign out all other sessions</span>
            </Button>
          ) : null
        }
      />
      {sessions.isPending ? (
        <SessionsSkeleton />
      ) : sessions.isError ? (
        <ErrorState compact title="Couldn't load your sessions" description={errorMessage(sessions.error)} onRetry={() => sessions.refetch()} retrying={sessions.isFetching} />
      ) : list.length ? (
        <ul className="divide-y divide-line" aria-label="Signed-in devices">
          {list.map((s, i) => (
            <SessionRow key={s.id} session={s} index={i} onRevoke={onRevoke} revoking={revoke.isPending && revoke.variables === s.id} />
          ))}
        </ul>
      ) : (
        <EmptyState compact tone="neutral" icon={MonitorSmartphone} title="No active sessions" description="Devices you sign in on appear here." />
      )}
      {sessions.isSuccess && list.length > 0 && !others ? (
        <p className="border-t border-line px-5 py-3 text-13 text-ink-muted">You're only signed in on this device.</p>
      ) : null}

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        icon={LogOut}
        title="Sign out all other sessions?"
        description={`${plural(others, 'other device')} will need to sign in again. This device stays signed in.`}
        confirmLabel="Sign out others"
        loading={revokeOthers.isPending}
        onConfirm={onRevokeOthers}
      />
    </Card>
  )
}

export default function SecurityPage() {
  return (
    <SettingsLayout>
      <SettingsSection title="Password" description="Use at least 8 characters. A long passphrase is stronger than a short, complex one.">
        <PasswordCard />
      </SettingsSection>
      <SettingsSection
        delay={0.05}
        title="Where you're signed in"
        description="If you don't recognise a device, sign it out and change your password."
      >
        <SessionsCard />
      </SettingsSection>
    </SettingsLayout>
  )
}
