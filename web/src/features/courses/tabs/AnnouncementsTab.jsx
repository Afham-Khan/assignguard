import { zodResolver } from '@hookform/resolvers/zod'
import { Megaphone, MoreHorizontal, Pencil, Pin, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { z } from 'zod'
import { formatDateTime, formatSmartDate } from '@/core/format'
import { applyServerErrors } from '@/core/forms'
import { errorMessage } from '@/core/query'
import {
  Alert,
  Avatar,
  Button,
  Card,
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  ErrorState,
  IconButton,
  Input,
  Markdown,
  SheetActions,
  SideSheet,
  Skeleton,
  SkeletonText,
  StatusPill,
  Switch,
  Tabs,
  TabsContent,
  Textarea,
  staggerStyle,
} from '@/shared/ui'
import { useAnnouncements, useDeleteAnnouncement, useSaveAnnouncement } from '../hooks/useCourses'

const schema = z.object({
  title: z.string().trim().min(3, 'Give it a title of at least 3 characters.').max(190, 'Keep the title under 190 characters.'),
  body: z.string().trim().min(1, 'Write the announcement.').max(10000, 'Keep it under 10,000 characters.'),
  pinned: z.boolean(),
})

function AnnouncementSheet({ open, onOpenChange, courseId, announcement }) {
  const save = useSaveAnnouncement(courseId)
  const [tab, setTab] = useState('write')
  const [banner, setBanner] = useState(null)
  const { register, handleSubmit, control, reset, setError, watch, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { title: '', body: '', pinned: false },
  })
  const { errors } = formState
  const body = watch('body')

  useEffect(() => {
    if (!open) return
    setTab('write')
    setBanner(null)
    reset(announcement ? { title: announcement.title, body: announcement.body, pinned: Boolean(announcement.pinned) } : { title: '', body: '', pinned: false })
  }, [open, announcement, reset])

  const onSubmit = handleSubmit(async (values) => {
    setBanner(null)
    try {
      await save.mutateAsync({ ...values, announcementId: announcement?.id })
      onOpenChange(false)
      toast.success(announcement ? 'Announcement updated' : 'Announcement posted', { description: announcement ? undefined : 'Enrolled students have been notified.' })
    } catch (err) {
      if (err.status === 422 && applyServerErrors(err, setError, { fields: ['title', 'body', 'pinned'] })) {
        if (err.errors?.body) setTab('write')
        return
      }
      setBanner(err.message)
    }
  })

  return (
    <SideSheet
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      icon={Megaphone}
      title={announcement ? 'Edit announcement' : 'New announcement'}
      description={announcement ? 'Students see the change right away (no new notification).' : 'Every enrolled student gets a notification.'}
      footer={
        <SheetActions
          start={
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
          }
        >
          <Button type="submit" form="announcement-form" loading={save.isPending}>
            {announcement ? 'Save changes' : 'Post announcement'}
          </Button>
        </SheetActions>
      }
    >
      <form id="announcement-form" onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        {banner ? <Alert tone="danger">{banner}</Alert> : null}
        <Input label="Title" required placeholder="Lab moved to Room 204" error={errors.title?.message} {...register('title')} />
        <Tabs
          value={tab}
          onValueChange={setTab}
          aria-label="Message editor"
          items={[
            { value: 'write', label: 'Write' },
            { value: 'preview', label: 'Preview' },
          ]}
        >
          <TabsContent value="write" className="pt-4" forceMount hidden={tab !== 'write'}>
            <Textarea
              rows={10}
              maxLength={10000}
              showCount
              label="Message"
              hint="Markdown: **bold**, *italic*, - lists, [links](https://…), `code`."
              value={body}
              error={errors.body?.message}
              {...register('body')}
            />
          </TabsContent>
          <TabsContent value="preview" className="pt-4">
            <div className="min-h-[220px] rounded-lg border border-line bg-surface-sunk px-4 py-3">
              {body?.trim() ? <Markdown source={body} /> : <p className="text-sm text-ink-subtle">Nothing to preview yet.</p>}
            </div>
          </TabsContent>
        </Tabs>
        <Controller
          name="pinned"
          control={control}
          render={({ field }) => (
            <Switch label="Pin to the top" description="Pinned announcements stay above newer ones until you unpin them." checked={field.value} onCheckedChange={field.onChange} />
          )}
        />
      </form>
    </SideSheet>
  )
}

function AnnouncementCard({ item, canManage, onEdit, onDelete, style }) {
  const edited = item.updated_at && item.created_at && item.updated_at !== item.created_at
  return (
    <Card as="article" className="animate-rise-in" style={style}>
      <header className="flex items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {item.pinned ? (
              <StatusPill tone="action" size="sm" dot={false}>
                <span className="inline-flex items-center gap-1">
                  <Pin className="size-3" aria-hidden="true" /> Pinned
                </span>
              </StatusPill>
            ) : null}
            <h3 className="min-w-0 font-display text-base font-semibold text-ink">{item.title}</h3>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 text-13 text-ink-subtle">
            {item.author ? (
              <span className="inline-flex items-center gap-1.5">
                <Avatar name={item.author.name} size="xs" />
                {item.author.name}
              </span>
            ) : null}
            <span aria-hidden="true">·</span>
            <time dateTime={item.created_at} title={formatDateTime(item.created_at)}>
              {formatSmartDate(item.created_at)}
            </time>
            {edited ? <span>· edited</span> : null}
          </p>
        </div>
        {canManage ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <IconButton icon={MoreHorizontal} label="Announcement actions" size="sm" className="-mr-2" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem icon={Pencil} onSelect={onEdit}>
                Edit
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem icon={Trash2} danger onSelect={onDelete}>
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </header>
      <div className="px-5 pb-5 pt-3">
        <Markdown source={item.body} />
      </div>
    </Card>
  )
}

/** Course announcements: pinned first, newest next. Owners post, edit and delete. */
export function AnnouncementsTab({ courseId, canManage }) {
  const q = useAnnouncements(courseId)
  const remove = useDeleteAnnouncement(courseId)
  const [editing, setEditing] = useState(null) // null closed · {} new · item
  const [deleting, setDeleting] = useState(null)
  const items = q.data?.pages.flatMap((p) => p.data) ?? []
  const total = q.data?.pages[0]?.meta?.total ?? items.length

  return (
    <div className="flex flex-col gap-4">
      {canManage || items.length ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-13 text-ink-muted">{q.isPending || !items.length ? ' ' : `${total} ${total === 1 ? 'announcement' : 'announcements'}`}</p>
          {canManage ? (
            <Button icon={Plus} onClick={() => setEditing({})}>
              New announcement
            </Button>
          ) : null}
        </div>
      ) : null}

      {q.isPending ? (
        [0, 1].map((i) => (
          <Card key={i} padded>
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="mt-2 h-3 w-1/4" />
            <SkeletonText lines={3} className="mt-5" />
          </Card>
        ))
      ) : q.isError ? (
        <Card>
          <ErrorState description={errorMessage(q.error)} onRetry={q.refetch} retrying={q.isFetching} />
        </Card>
      ) : !items.length ? (
        <Card>
          <EmptyState
            icon={Megaphone}
            tone={canManage ? 'action' : 'neutral'}
            title="No announcements yet"
            description={canManage ? 'Post updates, room changes and reminders. Every enrolled student gets a notification.' : 'Your teacher has not posted anything yet. You will be notified when they do.'}
            action={
              canManage ? (
                <Button icon={Plus} onClick={() => setEditing({})}>
                  Post the first announcement
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : (
        <>
          {items.map((item, i) => (
            <AnnouncementCard key={item.id} item={item} canManage={canManage} style={staggerStyle(i, 30)} onEdit={() => setEditing(item)} onDelete={() => setDeleting(item)} />
          ))}
          {q.hasNextPage ? (
            <div className="flex justify-center">
              <Button variant="secondary" loading={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
                Show older announcements
              </Button>
            </div>
          ) : null}
        </>
      )}

      {canManage ? (
        <>
          <AnnouncementSheet open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} courseId={courseId} announcement={editing?.id ? editing : null} />
          <ConfirmDialog
            open={Boolean(deleting)}
            onOpenChange={(o) => !o && setDeleting(null)}
            title="Delete this announcement?"
            description={deleting ? `"${deleting.title}" disappears for every student. This can't be undone.` : ''}
            confirmLabel="Delete announcement"
            loading={remove.isPending}
            onConfirm={() =>
              remove.mutate(deleting.id, {
                onSuccess: () => {
                  setDeleting(null)
                  toast.success('Announcement deleted')
                },
                onError: (e) => toast.error(e.message),
              })
            }
          />
        </>
      ) : null}
    </div>
  )
}
