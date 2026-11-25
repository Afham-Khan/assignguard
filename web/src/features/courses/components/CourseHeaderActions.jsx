import { Archive, ArchiveRestore, ChevronDown, KeyRound, MoreHorizontal, Pencil, RefreshCw, ToggleLeft, ToggleRight } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { cn } from '@/shared/lib/cn'
import {
  Alert,
  Button,
  ConfirmDialog,
  CopyButton,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconButton,
  Tooltip,
} from '@/shared/ui'
import { useArchiveCourse, useRegenerateJoinCode, useToggleJoin } from '../hooks/useCourses'
import { CourseFormSheet } from './CourseFormSheet'

/** Join code chip: code + copy, and (for the owner) regenerate / turn joining on or off. */
export function JoinCodeChip({ course, canManage }) {
  const regenerate = useRegenerateJoinCode(course.id)
  const toggle = useToggleJoin(course.id)
  const [confirm, setConfirm] = useState(false)
  if (!course.join_code) return null
  const on = course.join_enabled && !course.is_archived

  const run = (m, after) =>
    m.mutate(undefined, {
      onSuccess: (c) => {
        after?.()
        toast.success(m === regenerate ? 'New join code generated' : c.join_enabled ? 'Joining turned on' : 'Joining turned off', {
          description: m === regenerate ? `Share ${c.join_code} with your students. The old code no longer works.` : undefined,
        })
      },
      onError: (e) => toast.error(e.message),
    })

  return (
    <div className="flex h-9 shrink-0 items-center rounded-md border border-line-strong bg-surface pl-2.5 shadow-xs coarse:h-11 max-sm:!basis-full">
      <Tooltip content={on ? 'Students can join with this code' : 'Joining by code is off'}>
        <span className="mr-auto inline-flex min-w-0 items-center gap-2">
          <KeyRound className="size-4 shrink-0 text-ink-subtle" aria-hidden="true" />
          <span className="sr-only">Join code</span>
          <span className={cn('font-mono text-sm font-semibold tracking-[0.12em]', on ? 'text-ink' : 'text-ink-subtle line-through decoration-1')}>{course.join_code}</span>
          <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full', on ? 'bg-success' : 'bg-ink-subtle')} />
          <span className="sr-only">{on ? 'joining on' : 'joining off'}</span>
        </span>
      </Tooltip>
      <CopyButton value={course.join_code} label="Copy join code" size="sm" className="ml-1" />
      {canManage ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton icon={ChevronDown} label="Join code options" size="sm" tooltip={false} className="mr-0.5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Join code</DropdownMenuLabel>
            <DropdownMenuItem icon={RefreshCw} disabled={course.is_archived} onSelect={() => setConfirm(true)}>
              Generate a new code
            </DropdownMenuItem>
            <DropdownMenuItem icon={course.join_enabled ? ToggleLeft : ToggleRight} disabled={course.is_archived} onSelect={() => run(toggle)}>
              {course.join_enabled ? 'Turn joining off' : 'Turn joining on'}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <span className="w-1" />
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        danger={false}
        icon={RefreshCw}
        title="Generate a new join code?"
        description={`${course.join_code} stops working immediately. Students already enrolled stay in the course.`}
        confirmLabel="Generate new code"
        loading={regenerate.isPending}
        onConfirm={() => run(regenerate, () => setConfirm(false))}
      />
    </div>
  )
}

/** Archived course: a calm notice above the tabs (write actions are hidden); the owner can restore in place. */
export function ArchivedNotice({ course, canRestore }) {
  const archive = useArchiveCourse(course.id)
  return (
    <Alert
      tone="neutral"
      icon={Archive}
      title="This course is archived"
      className="mb-6"
      action={
        canRestore ? (
          <Button
            size="sm"
            variant="secondary"
            icon={ArchiveRestore}
            loading={archive.isPending}
            onClick={() =>
              archive.mutate(false, {
                onSuccess: () => toast.success('Course restored'),
                onError: (e) => toast.error(e.message),
              })
            }
          >
            Restore
          </Button>
        ) : null
      }
    >
      It is read-only: no new students, assignments, announcements or references. Submissions and grades stay available.
    </Alert>
  )
}

/** Owner actions in the course header: Edit (side sheet) and Archive / Restore (confirm). */
export function CourseOwnerActions({ course }) {
  const [editing, setEditing] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const archive = useArchiveCourse(course.id)
  const archiving = !course.is_archived

  return (
    <>
      <Button variant="secondary" icon={Pencil} onClick={() => setEditing(true)}>
        Edit
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconButton icon={MoreHorizontal} label="More course actions" variant="secondary" className="max-sm:!flex-none" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {archiving ? (
            <DropdownMenuItem icon={Archive} onSelect={() => setConfirm(true)}>
              Archive course
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem icon={ArchiveRestore} onSelect={() => setConfirm(true)}>
              Restore course
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="max-w-[240px] whitespace-normal font-normal normal-case tracking-normal">
            {archiving ? 'Archiving hides the course from active lists and stops new students joining.' : 'Restoring brings the course back to active lists.'}
          </DropdownMenuLabel>
        </DropdownMenuContent>
      </DropdownMenu>
      <CourseFormSheet open={editing} onOpenChange={setEditing} course={course} />
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        danger={archiving}
        icon={archiving ? Archive : ArchiveRestore}
        title={archiving ? `Archive ${course.code}?` : `Restore ${course.code}?`}
        description={
          archiving
            ? 'Students keep read access to their submissions and grades, but no one can join. You can restore it any time.'
            : 'The course returns to your active list. Joining by code follows the join setting.'
        }
        typeToConfirm={archiving ? course.code : undefined}
        confirmLabel={archiving ? 'Archive course' : 'Restore course'}
        loading={archive.isPending}
        onConfirm={() =>
          archive.mutate(archiving, {
            onSuccess: () => {
              setConfirm(false)
              toast.success(archiving ? 'Course archived' : 'Course restored')
            },
            onError: (e) => toast.error(e.message),
          })
        }
      />
    </>
  )
}
