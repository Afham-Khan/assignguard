import { CircleDot, FileSpreadsheet, ShieldCheck, UserPlus, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { formatDate, formatDateTime, formatRelative } from '@/core/format'
import { errorMessage } from '@/core/query'
import { PageContainer } from '@/shared/layout/PageContainer'
import { useNow } from '@/shared/lib/useNow'
import { Avatar, Button, DataTable, PageHeader, StatusPill, useTableState } from '@/shared/ui'
import { AddUserSheet } from './components/AddUserSheet'
import { ImportUsersDialog } from './components/ImportUsersDialog'
import { ROLE_OPTIONS, RoleBadge } from './components/RoleBadge'
import { UserDetailSheet } from './components/UserDetailSheet'
import { useAdminUsers } from './hooks/useAdmin'

const STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '0', label: 'Deactivated' },
]

export default function AdminUsersPage() {
  const t = useTableState({ filters: ['role', 'active'], defaultSort: { id: 'name', desc: false } })
  const [sp, setSp] = useSearchParams()
  const now = useNow(60_000)
  const [adding, setAdding] = useState(false)
  const [importing, setImporting] = useState(false)

  // The API takes one role and one status (not arrays), so the chips are single-choice.
  const params = useMemo(() => ({ ...t.params, role: t.filters.role[0], active: t.filters.active[0] }), [t.params, t.filters])
  const q = useAdminUsers(params)

  const openId = sp.get('user')
  const openUser = (id) =>
    setSp(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (id) next.set('user', String(id))
        else next.delete('user')
        return next
      },
      { replace: !id },
    )

  const columns = useMemo(
    () => [
      {
        accessorKey: 'name',
        header: 'Name',
        cell: ({ row }) => (
          <span className="flex min-w-0 items-center gap-2.5">
            <Avatar name={row.original.name} size="sm" />
            <span className="min-w-0">
              <span className="block truncate font-medium text-ink">{row.original.name}</span>
              <span className="block truncate text-xs text-ink-subtle">{row.original.email}</span>
            </span>
          </span>
        ),
      },
      { accessorKey: 'role', header: 'Role', cell: ({ getValue }) => <RoleBadge role={getValue()} /> },
      {
        accessorKey: 'student_no',
        header: 'Student no.',
        enableSorting: false,
        meta: { hideBelow: 'lg' },
        cell: ({ getValue }) => (getValue() ? <span className="whitespace-nowrap font-mono text-13 text-ink-muted">{getValue()}</span> : <span className="text-ink-subtle">—</span>),
      },
      {
        accessorKey: 'department',
        header: 'Department',
        enableSorting: false,
        meta: { hideBelow: 'xl' },
        cell: ({ getValue }) => <span className="block max-w-[200px] truncate text-ink-muted">{getValue() || '—'}</span>,
      },
      {
        accessorKey: 'is_active',
        header: 'Status',
        enableSorting: false,
        meta: { exportValue: (r) => (r.is_active ? 'Active' : 'Deactivated') },
        cell: ({ getValue }) => <StatusPill status={getValue() ? 'active' : 'inactive'} size="sm" />,
      },
      {
        accessorKey: 'last_login_at',
        header: 'Last sign-in',
        meta: { hideBelow: 'md', exportValue: (r) => r.last_login_at ?? '' },
        cell: ({ getValue }) =>
          getValue() ? (
            <span className="whitespace-nowrap text-ink-muted" title={formatDateTime(getValue())}>
              {formatRelative(getValue(), now)}
            </span>
          ) : (
            <span className="text-ink-subtle">Never</span>
          ),
      },
      {
        accessorKey: 'created_at',
        header: 'Created',
        meta: { hideBelow: 'lg', exportValue: (r) => r.created_at },
        cell: ({ getValue }) => <span className="whitespace-nowrap text-ink-muted">{formatDate(getValue())}</span>,
      },
    ],
    [now],
  )

  const addButton = (
    <Button size="sm" icon={UserPlus} onClick={() => setAdding(true)}>
      Add user
    </Button>
  )

  return (
    <PageContainer>
      <PageHeader
        title="Users"
        subtitle="Create, import, edit and deactivate accounts. New people get an email to set their password."
        actions={
          <>
            <Button variant="secondary" icon={FileSpreadsheet} onClick={() => setImporting(true)}>
              Import CSV
            </Button>
            <Button icon={UserPlus} onClick={() => setAdding(true)}>
              Add user
            </Button>
          </>
        }
      />
      <DataTable
        label="Users"
        title="All accounts"
        total={q.data?.meta?.total}
        columns={columns}
        data={q.data?.data}
        loading={q.isFetching}
        error={q.error ? errorMessage(q.error) : undefined}
        onRetry={q.refetch}
        onRefresh={q.refetch}
        refreshing={q.isFetching}
        search={{ value: t.search, onChange: t.setSearch, placeholder: 'Search name, email or student no.' }}
        filters={[
          { id: 'role', label: 'Role', icon: ShieldCheck, options: ROLE_OPTIONS, value: t.filters.role[0] ?? '', onChange: (v) => t.setFilter('role', v) },
          { id: 'active', label: 'Status', icon: CircleDot, options: STATUS_OPTIONS, value: t.filters.active[0] ?? '', onChange: (v) => t.setFilter('active', v) },
        ]}
        onClearFilters={t.reset}
        sorting={t.sorting}
        onSortingChange={t.setSorting}
        manualSorting
        storageKey="admin-users"
        exportable="users"
        onRowClick={(r) => openUser(r.id)}
        empty={{ icon: Users, title: 'No users yet', description: 'Add people one by one, or import a CSV of the whole class.', action: addButton }}
        pagination={{ page: t.page, pageSize: t.pageSize, total: q.data?.meta?.total ?? 0, onPageChange: t.setPage, onPageSizeChange: t.setPageSize }}
        getRowId={(r) => String(r.id)}
      />
      <UserDetailSheet userId={openId} onOpenChange={(o) => !o && openUser(null)} />
      <AddUserSheet open={adding} onOpenChange={setAdding} onCreated={(u) => openUser(u.id)} />
      <ImportUsersDialog open={importing} onOpenChange={setImporting} />
    </PageContainer>
  )
}
