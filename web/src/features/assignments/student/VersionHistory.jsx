import { Download, History, ReceiptText } from 'lucide-react'
import { useMemo } from 'react'
import { toast } from 'sonner'
import { formatFileSize, formatSmartDate, toDate } from '@/core/format'
import { downloadVersion } from '@/features/submissions/hooks/useSubmissions'
import { Badge, DataTable, StatusPill } from '@/shared/ui'

/** Every version the student uploaded, newest first, with its receipt and a download. */
export function VersionHistory({ submission, assignment, onReceipt }) {
  const versions = useMemo(() => [...(submission?.versions ?? [])].sort((x, y) => y.version_no - x.version_no), [submission])
  const latestNo = versions[0]?.version_no
  const due = toDate(assignment.due_at)

  const columns = useMemo(
    () => [
      {
        accessorKey: 'version_no',
        header: 'Version',
        cell: ({ row }) => (
          <span className="flex min-w-0 items-center gap-2">
            <span className="font-display font-semibold tabular-nums text-ink">v{row.original.version_no}</span>
            {row.original.version_no === latestNo ? (
              <Badge tone="action" size="sm">
                Latest
              </Badge>
            ) : null}
            <span className="min-w-0 truncate text-13 text-ink-muted sm:hidden">{row.original.original_name}</span>
          </span>
        ),
      },
      {
        accessorKey: 'original_name',
        header: 'File',
        meta: { hideInCard: true },
        cell: ({ row }) => (
          <span className="block min-w-0 max-w-[280px]">
            <span className="block truncate text-ink">{row.original.original_name}</span>
            {row.original.note ? <span className="block truncate text-xs text-ink-subtle" title={row.original.note}>“{row.original.note}”</span> : null}
          </span>
        ),
      },
      { accessorKey: 'size', header: 'Size', meta: { align: 'end', hideBelow: 'md' }, cell: ({ getValue }) => <span className="whitespace-nowrap tabular-nums text-ink-muted">{formatFileSize(getValue())}</span> },
      {
        accessorKey: 'submitted_at',
        header: 'Submitted',
        cell: ({ getValue }) => {
          const at = toDate(getValue())
          const late = due && at && at > due
          return (
            <span className="inline-flex flex-wrap items-center gap-2 whitespace-nowrap text-ink-muted">
              {formatSmartDate(getValue())}
              {late ? (
                <StatusPill tone="warning" size="sm">
                  Late
                </StatusPill>
              ) : null}
            </span>
          )
        },
      },
      {
        accessorKey: 'receipt_code',
        header: 'Receipt',
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => onReceipt(row.original.id)}
            className="inline-flex h-7 items-center gap-1.5 rounded-md px-1.5 font-mono text-13 font-medium text-action transition-colors hover:bg-action-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action coarse:h-11"
          >
            <ReceiptText className="size-3.5" aria-hidden="true" />
            {row.original.receipt_code}
          </button>
        ),
      },
    ],
    [latestNo, due, onReceipt],
  )

  if (!versions.length) return null

  return (
    <DataTable
      label="Version history"
      title="Version history"
      description="Each upload is kept with its own receipt. Only the newest one is graded."
      total={versions.length}
      columns={columns}
      data={versions}
      viewControls={false}
      rowActions={(v) => [
        {
          label: 'Download',
          icon: Download,
          onSelect: async () => {
            const res = await downloadVersion(v)
            if (!res.ok) toast.error(res.message)
          },
        },
        { label: 'View receipt', icon: ReceiptText, onSelect: () => onReceipt(v.id) },
      ]}
      empty={{ icon: History, title: 'No versions yet' }}
      getRowId={(r) => String(r.id)}
    />
  )
}
