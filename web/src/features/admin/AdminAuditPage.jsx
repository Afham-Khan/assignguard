import { ArrowUpRight, ListFilter, ScrollText, Tags, UserRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { formatDateTime, formatRelative } from '@/core/format'
import { errorMessage } from '@/core/query'
import { PageContainer } from '@/shared/layout/PageContainer'
import { useNow } from '@/shared/lib/useNow'
import { cn } from '@/shared/lib/cn'
import { Avatar, Button, CopyButton, DataTable, DateRangeFilter, KeyValueList, PageHeader, SideSheet, useTableState } from '@/shared/ui'
import { ACTION_GROUPS, actionPhrase, actionTone, describeEvent, subjectLabel, subjectLink } from './auditActions'
import { RoleBadge } from './components/RoleBadge'
import { useAdminUsers, useAuditLogs } from './hooks/useAdmin'

const ACTOR_PARAMS = { per_page: 100, sort: 'name', direction: 'asc' }
const TONE_TEXT = { danger: 'text-danger', warning: 'text-warning', neutral: 'text-ink' }

const metaLabel = (key) => key.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

function MetaValue({ value }) {
  if (value === null || value === undefined || value === '') return <span className="text-ink-subtle">—</span>
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (Array.isArray(value) && value.every((v) => typeof v !== 'object')) return value.length ? value.join(', ') : <span className="text-ink-subtle">None</span>
  if (typeof value === 'object')
    return <pre className="overflow-x-auto whitespace-pre-wrap break-words rounded-md bg-surface-sunk px-2.5 py-2 font-mono text-xs text-ink ring-1 ring-line">{JSON.stringify(value, null, 2)}</pre>
  return String(value)
}

function SubjectCell({ type, id }) {
  if (!type) return <span className="text-ink-subtle">—</span>
  const to = subjectLink(type, id)
  const text = (
    <>
      {subjectLabel(type)}
      {id ? <span className="font-mono text-xs text-ink-subtle"> #{id}</span> : null}
    </>
  )
  return to ? (
    <Link to={to} onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-0.5 whitespace-nowrap rounded text-ink-muted hover:text-action coarse:-my-3.5 coarse:py-3.5 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action">
      {text}
      <ArrowUpRight className="size-3" aria-hidden="true" />
    </Link>
  ) : (
    <span className="whitespace-nowrap text-ink-muted">{text}</span>
  )
}

function EventSheet({ event, onOpenChange, onFilterActor }) {
  const now = useNow(60_000)
  const meta = event?.meta && !Array.isArray(event.meta) ? Object.entries(event.meta) : []
  const to = event ? subjectLink(event.subject_type, event.subject_id) : null
  return (
    <SideSheet open={Boolean(event)} onOpenChange={onOpenChange} icon={ScrollText} title="Audit event" description={event ? describeEvent(event) : undefined}>
      {event ? (
        <>
          <KeyValueList
            items={[
              {
                label: 'When',
                value: (
                  <>
                    {formatDateTime(event.created_at)} <span className="text-ink-subtle">· {formatRelative(event.created_at, now)}</span>
                  </>
                ),
              },
              {
                label: 'Who',
                value: event.actor ? (
                  <span className="flex flex-wrap items-center gap-2">
                    {event.actor.name} <RoleBadge role={event.actor.role} />
                  </span>
                ) : (
                  'No signed-in user'
                ),
              },
              { label: 'Action', value: <code className="font-mono text-13">{event.action}</code> },
              {
                label: 'Record',
                value: event.subject_type ? (
                  to ? (
                    <Link to={to} className="inline-flex items-center gap-1 font-medium text-action hover:underline">
                      {subjectLabel(event.subject_type)} #{event.subject_id} <ArrowUpRight className="size-3.5" aria-hidden="true" />
                    </Link>
                  ) : (
                    `${subjectLabel(event.subject_type)}${event.subject_id ? ` #${event.subject_id}` : ''}`
                  )
                ) : (
                  '—'
                ),
              },
              {
                label: 'IP address',
                value: event.ip ? (
                  <span className="inline-flex items-center gap-1 font-mono text-13">
                    {event.ip} <CopyButton value={event.ip} label="Copy IP address" />
                  </span>
                ) : (
                  '—'
                ),
              },
              { label: 'Event ID', value: event.id, mono: true },
            ]}
          />
          <h3 className="mb-1 mt-6 text-13 font-semibold text-ink">Details recorded</h3>
          {meta.length ? (
            <KeyValueList items={meta.map(([k, v]) => ({ id: k, label: metaLabel(k), value: <MetaValue value={v} /> }))} />
          ) : (
            <p className="rounded-lg border border-dashed border-line-strong px-4 py-4 text-center text-13 text-ink-muted">No extra details were recorded for this event.</p>
          )}
          {event.actor ? (
            <Button variant="secondary" icon={ListFilter} className="mt-6" onClick={() => onFilterActor(event.actor.id)}>
              Show only {event.actor.name}&rsquo;s activity
            </Button>
          ) : null}
        </>
      ) : null}
    </SideSheet>
  )
}

/** Everything that changed, newest first (50 per page). Filters live in the URL so a filtered view can be shared. */
export default function AdminAuditPage() {
  const t = useTableState({ filters: ['action', 'actor_id', 'from', 'to'], defaultPageSize: 50, defaultSort: { id: 'created_at', desc: true } })
  const now = useNow(60_000)
  const [open, setOpen] = useState(null)
  const actors = useAdminUsers(ACTOR_PARAMS)
  const f = t.filters
  const params = useMemo(
    () => ({ ...t.params, action: f.action[0], actor_id: f.actor_id[0], from: f.from[0], to: f.to[0] }),
    [t.params, f],
  )
  const q = useAuditLogs(params)

  const columns = useMemo(
    () => [
      {
        accessorKey: 'created_at',
        header: 'Time',
        meta: { exportValue: (r) => r.created_at },
        cell: ({ getValue }) => (
          <span className="block whitespace-nowrap">
            <span className="block text-ink">{formatRelative(getValue(), now)}</span>
            <span className="block text-xs tabular-nums text-ink-subtle">{formatDateTime(getValue())}</span>
          </span>
        ),
      },
      {
        id: 'actor',
        accessorFn: (r) => r.actor?.name ?? '',
        header: 'Who',
        enableSorting: false,
        cell: ({ row }) =>
          row.original.actor ? (
            <span className="flex min-w-0 items-center gap-2">
              <Avatar name={row.original.actor.name} size="xs" />
              <span className="truncate text-ink">{row.original.actor.name}</span>
            </span>
          ) : (
            <span className="text-ink-subtle">{row.original.action === 'auth.login_failed' ? 'Unknown visitor' : 'System'}</span>
          ),
      },
      {
        accessorKey: 'action',
        header: 'Action',
        enableSorting: false,
        meta: { exportValue: (r) => r.action },
        cell: ({ getValue }) => (
          <span className="block min-w-0">
            <span className={cn('block first-letter:uppercase', TONE_TEXT[actionTone(getValue())])}>{actionPhrase(getValue())}</span>
            <code className="block truncate font-mono text-2xs text-ink-subtle">{getValue()}</code>
          </span>
        ),
      },
      {
        id: 'subject',
        accessorFn: (r) => (r.subject_type ? `${r.subject_type} #${r.subject_id ?? ''}` : ''),
        header: 'Record',
        enableSorting: false,
        meta: { hideBelow: 'md' },
        cell: ({ row }) => <SubjectCell type={row.original.subject_type} id={row.original.subject_id} />,
      },
      { accessorKey: 'ip', header: 'IP', enableSorting: false, meta: { hideBelow: 'lg' }, cell: ({ getValue }) => <span className="whitespace-nowrap font-mono text-xs text-ink-muted">{getValue() ?? '—'}</span> },
    ],
    [now],
  )

  const actorOptions = (actors.data?.data ?? []).map((u) => ({ value: String(u.id), label: u.name, hint: u.email }))
  const dated = Boolean(f.from[0] || f.to[0])

  return (
    <PageContainer>
      <PageHeader title="Audit log" subtitle="Every write that matters: who did it, to which record, when and from where. Entries can't be edited or deleted." />
      <DataTable
        label="Audit log"
        title="Events"
        total={q.data?.meta?.total}
        columns={columns}
        data={q.data?.data}
        loading={q.isFetching}
        error={q.error ? errorMessage(q.error) : undefined}
        onRetry={q.refetch}
        onRefresh={q.refetch}
        refreshing={q.isFetching}
        filters={[
          { id: 'action', label: 'Area', icon: Tags, options: ACTION_GROUPS, value: f.action[0] ?? '', onChange: (v) => t.setFilter('action', v) },
          { id: 'actor_id', label: 'Person', icon: UserRound, options: actorOptions, value: f.actor_id[0] ?? '', onChange: (v) => t.setFilter('actor_id', v) },
        ]}
        toolbar={<DateRangeFilter label="Date" from={f.from[0] ?? ''} to={f.to[0] ?? ''} onChange={(r) => t.setFilters({ from: r.from, to: r.to })} />}
        onClearFilters={t.reset}
        sorting={t.sorting}
        onSortingChange={t.setSorting}
        manualSorting
        storageKey="admin-audit"
        exportable="audit-log"
        onRowClick={setOpen}
        empty={
          dated
            ? { icon: ScrollText, title: 'Nothing in this period', description: 'No events were recorded between these dates.', action: <Button variant="secondary" size="sm" onClick={t.reset}>Clear filters</Button> }
            : { icon: ScrollText, title: 'No events yet', description: 'Sign-ins, course changes, grading and settings changes are recorded here.' }
        }
        pagination={{ page: t.page, pageSize: t.pageSize, total: q.data?.meta?.total ?? 0, onPageChange: t.setPage, onPageSizeChange: t.setPageSize }}
        getRowId={(r) => String(r.id)}
      />
      <EventSheet
        event={open}
        onOpenChange={(o) => !o && setOpen(null)}
        onFilterActor={(id) => {
          setOpen(null)
          t.setFilter('actor_id', String(id))
        }}
      />
    </PageContainer>
  )
}
