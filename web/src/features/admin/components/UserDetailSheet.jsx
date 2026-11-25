import { zodResolver } from '@hookform/resolvers/zod'
import { BookOpen, ChevronRight, KeyRound, Pencil, Power, PowerOff, UserRound } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { useMe } from '@/core/auth'
import { useNow } from '@/shared/lib/useNow'
import { formatCount, formatDate, formatDateTime, formatRelative } from '@/core/format'
import { applyServerErrors } from '@/core/forms'
import { errorMessage } from '@/core/query'
import { Avatar, Badge, Button, ConfirmDialog, CopyButton, EmptyState, ErrorState, KeyValueList, SheetActions, SideSheet, Skeleton, SkeletonText, StatusPill } from '@/shared/ui'
import { useAdminUser, useSendReset, useToggleActive, useUpdateUser } from '../hooks/useAdmin'
import { RoleBadge } from './RoleBadge'
import { USER_FIELDS, UserFormFields, toUserBody, toUserForm, userSchema } from './UserFormFields'

function CourseList({ title, courses, empty, teacherLine }) {
  return (
    <section className="mt-6">
      <h3 className="mb-2 flex items-center gap-2 text-13 font-semibold text-ink">
        {title}
        <Badge size="sm">{courses.length}</Badge>
      </h3>
      {courses.length ? (
        <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line">
          {courses.map((c) => (
            <li key={c.id}>
              <Link
                to={`/courses/${c.id}`}
                className="flex min-h-11 items-center gap-3 px-3.5 py-2.5 transition-colors duration-150 hover:bg-surface-hover focus-visible:outline-offset-[-2px]"
              >
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-ink-muted">{c.code}</span>
                    <span className="truncate text-sm font-medium text-ink">{c.title}</span>
                  </span>
                  <span className="block truncate text-xs text-ink-subtle">
                    {[c.term, c.section && `Section ${c.section}`, teacherLine ? c.teacher?.name : c.students_count !== undefined && `${formatCount(c.students_count)} students`].filter(Boolean).join(' · ')}
                  </span>
                </span>
                {c.is_archived ? <StatusPill status="archived" size="sm" /> : null}
                <ChevronRight className="size-4 shrink-0 text-ink-subtle" aria-hidden="true" />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <div className="rounded-lg border border-dashed border-line-strong px-4 py-5 text-center text-13 text-ink-muted">{empty}</div>
      )}
    </section>
  )
}

function Profile({ user }) {
  const now = useNow(60_000)
  return (
    <>
      <div className="flex items-center gap-4">
        <Avatar name={user.name} size="lg" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-2 text-13 text-ink-muted">
            <RoleBadge role={user.role} />
            {user.department ? <span className="truncate">{user.department}</span> : null}
          </p>
          <p className="mt-1 flex min-w-0 items-center gap-1 text-13 text-ink-muted">
            <a href={`mailto:${user.email}`} className="truncate hover:text-action hover:underline">
              {user.email}
            </a>
            <CopyButton value={user.email} label="Copy email" />
          </p>
        </div>
      </div>
      <KeyValueList
        className="mt-4"
        items={[
          { label: 'Student number', value: user.student_no, mono: true, hidden: user.role !== 'student' },
          { label: 'Status', value: <StatusPill status={user.is_active ? 'active' : 'inactive'} size="sm" /> },
          { label: 'Last sign-in', value: user.last_login_at ? <span title={formatDateTime(user.last_login_at)}>{formatRelative(user.last_login_at, now)}</span> : 'Never signed in' },
          { label: 'Account created', value: formatDate(user.created_at) },
          { label: 'Submissions', value: formatCount(user.submissions_count ?? 0), hidden: user.role !== 'student' },
        ]}
      />
      {user.role === 'teacher' || user.taught_courses?.length ? (
        <CourseList title="Courses taught" courses={user.taught_courses ?? []} empty="Not teaching any course yet. Teachers create their own courses." />
      ) : null}
      {user.role === 'student' || user.enrolled_courses?.length ? (
        <CourseList title="Enrolled in" courses={user.enrolled_courses ?? []} teacherLine empty="Not enrolled anywhere yet. Students join with a course code, or a teacher adds them." />
      ) : null}
    </>
  )
}

function ProfileSkeleton() {
  return (
    <div>
      <div className="flex items-center gap-4">
        <Skeleton className="size-12" rounded="full" />
        <div className="flex-1">
          <Skeleton className="h-4 w-2/5" />
          <Skeleton className="mt-2 h-3.5 w-3/5" />
        </div>
      </div>
      <SkeletonText lines={6} className="mt-6" />
    </div>
  )
}

/** One user beside the list: facts, courses, and the account actions (edit, activate/deactivate, password reset). */
export function UserDetailSheet({ userId, onOpenChange }) {
  const { user: me } = useMe()
  const q = useAdminUser(userId)
  const user = q.data
  const [editingId, setEditingId] = useState(null)
  const editing = editingId !== null && editingId === userId
  const setEditing = (on) => setEditingId(on ? userId : null)
  const [confirming, setConfirming] = useState(false)
  const update = useUpdateUser(userId)
  const toggle = useToggleActive()
  const reset = useSendReset()
  const isSelf = me && user && me.id === user.id
  const form = useForm({ resolver: zodResolver(userSchema), defaultValues: toUserForm(user) })

  const startEdit = () => {
    form.reset(toUserForm(user))
    setEditing(true)
  }

  const save = form.handleSubmit(async (values) => {
    try {
      await update.mutateAsync(toUserBody(values))
      toast.success('Changes saved')
      setEditing(false)
    } catch (err) {
      if (err.status === 422 && applyServerErrors(err, form.setError, { fields: USER_FIELDS })) return
      toast.error("Couldn't save the changes", { description: err.message })
    }
  })

  const doToggle = async () => {
    try {
      const updated = await toggle.mutateAsync(user.id)
      toast.success(updated.is_active ? `${user.name} can sign in again` : `${user.name} is deactivated`, {
        description: updated.is_active ? undefined : 'They were signed out and cannot sign in until reactivated.',
      })
      setConfirming(false)
    } catch (err) {
      toast.error("Couldn't change the account status", { description: err.message })
    }
  }

  const sendReset = async () => {
    try {
      await reset.mutateAsync(user.id)
      toast.success('Password reset link sent', { description: `Sent to ${user.email}.` })
    } catch (err) {
      toast.error("Couldn't send the link", { description: err.message })
    }
  }

  const ownsCourses = user?.role === 'teacher' && (user?.taught_courses?.length ?? 0) > 0
  const roleLockReason = isSelf ? 'You cannot change your own role.' : ownsCourses ? 'This teacher owns courses, so the role stays Teacher.' : undefined

  let body
  if (q.isPending) body = <ProfileSkeleton />
  else if (q.isError) body = <ErrorState compact description={errorMessage(q.error)} onRetry={q.refetch} retrying={q.isFetching} />
  else if (!user) body = <EmptyState compact icon={UserRound} title="User not found" />
  else if (editing)
    body = (
      <form id="edit-user-form" onSubmit={save} noValidate>
        <UserFormFields form={form} roleLocked={Boolean(roleLockReason)} roleLockReason={roleLockReason} />
      </form>
    )
  else body = <Profile user={user} />

  const footer = !user ? null : editing ? (
    <SheetActions
      start={
        <Button variant="ghost" onClick={() => setEditing(false)} disabled={update.isPending}>
          Cancel
        </Button>
      }
    >
      <Button type="submit" form="edit-user-form" loading={update.isPending} disabled={!form.formState.isDirty}>
        Save changes
      </Button>
    </SheetActions>
  ) : (
    <SheetActions
      start={
        <>
          <Button variant="ghost" icon={KeyRound} onClick={sendReset} loading={reset.isPending}>
            <span className="max-sm:hidden">Send password reset</span>
            <span className="sm:hidden">Reset</span>
          </Button>
          {isSelf ? null : (
            <Button variant={user.is_active ? 'danger-soft' : 'secondary'} icon={user.is_active ? PowerOff : Power} onClick={() => setConfirming(true)}>
              {user.is_active ? 'Deactivate' : 'Activate'}
            </Button>
          )}
        </>
      }
    >
      <Button icon={Pencil} onClick={startEdit}>
        Edit
      </Button>
    </SheetActions>
  )

  return (
    <>
      <SideSheet
        open={Boolean(userId)}
        onOpenChange={onOpenChange}
        icon={editing ? Pencil : UserRound}
        title={editing ? 'Edit user' : (user?.name ?? 'User')}
        description={editing ? 'Changes apply as soon as you save.' : isSelf ? 'This is your own account.' : undefined}
        status={!editing && user ? <StatusPill status={user.is_active ? 'active' : 'inactive'} size="sm" /> : null}
        footer={footer}
      >
        {body}
        {!editing && user && !user.is_active ? (
          <p className="mt-5 rounded-lg bg-surface-sunk px-3.5 py-3 text-13 text-ink-muted">
            <BookOpen className="mr-1.5 inline size-3.5 align-[-2px]" aria-hidden="true" />
            This account is deactivated. Its courses, submissions and grades stay on record.
          </p>
        ) : null}
      </SideSheet>
      {user ? (
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          danger={user.is_active}
          icon={user.is_active ? PowerOff : Power}
          title={user.is_active ? `Deactivate ${user.name}?` : `Reactivate ${user.name}?`}
          description={
            user.is_active
              ? 'They will be signed out on every device and cannot sign in until you reactivate the account. Courses, submissions and grades stay on record.'
              : 'They can sign in again with their existing password. Nothing else changes.'
          }
          confirmLabel={user.is_active ? 'Deactivate' : 'Reactivate'}
          loading={toggle.isPending}
          onConfirm={doToggle}
        />
      ) : null}
    </>
  )
}
