import { ExternalLink, Printer, ReceiptText, ShieldCheck } from 'lucide-react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router'
import { formatDateTime, formatFileSize } from '@/core/format'
import { errorMessage } from '@/core/query'
import { Button, CopyButton, ErrorState, KeyValueList, SheetActions, SideSheet, Skeleton, StatusPill } from '@/shared/ui'
import { useMySubmission, useReceipt } from '../hooks/useSubmissions'

const printOnly = () => {
  const body = document.body
  const done = () => {
    body.classList.remove('ag-printing')
    window.removeEventListener('afterprint', done)
  }
  body.classList.add('ag-printing')
  window.addEventListener('afterprint', done)
  window.print()
  window.setTimeout(done, 1000)
}

function CodeValue({ value, label, wrap }) {
  return (
    <span className="flex min-w-0 items-start gap-1.5">
      <code className={wrap ? 'min-w-0 break-all pt-1.5 font-mono text-13 leading-5 text-ink' : 'pt-1 font-mono text-sm font-semibold tracking-wide text-ink'}>{value}</code>
      <CopyButton value={value} label={label} size="xs" className="-mt-0.5" />
    </span>
  )
}

const rows = (r) => [
  { label: 'Receipt code', value: <CodeValue value={r.receipt_code} label="Copy receipt code" /> },
  { label: 'SHA-256', value: <CodeValue value={r.sha256} label="Copy SHA-256" wrap /> },
  { label: 'File', value: <span className="break-all">{r.original_name}</span> },
  { label: 'Size', value: formatFileSize(r.size) },
  {
    label: 'Submitted',
    value: (
      <span className="inline-flex flex-wrap items-center gap-2">
        {formatDateTime(r.submitted_at)}
        {r.is_late ? (
          <StatusPill tone="warning" size="sm">
            Late
          </StatusPill>
        ) : null}
      </span>
    ),
  },
  { label: 'Version', value: `Version ${r.version_no}` },
  { label: 'Course', value: `${r.course?.code} · ${r.course?.title}` },
  { label: 'Assignment', value: r.assignment?.title },
  { label: 'Student', value: [r.student?.name, r.student?.student_no].filter(Boolean).join(' · ') },
]

/** The printed copy: a plain document with the same facts (only it prints while body has .ag-printing). */
function PrintableReceipt({ receipt }) {
  return createPortal(
    <div className="ag-print-root bg-white p-10 text-black">
      <p className="text-xs font-semibold uppercase tracking-[0.12em]">AssignGuard · Submission receipt</p>
      <h1 className="mt-2 font-mono text-3xl font-semibold text-black">{receipt.receipt_code}</h1>
      <table className="mt-8 w-full border-collapse text-sm">
        <tbody>
          {[
            ['SHA-256', receipt.sha256],
            ['File', receipt.original_name],
            ['Size', formatFileSize(receipt.size)],
            ['Submitted', `${formatDateTime(receipt.submitted_at)}${receipt.is_late ? ' (late)' : ''}`],
            ['Version', String(receipt.version_no)],
            ['Course', `${receipt.course?.code} · ${receipt.course?.title}`],
            ['Assignment', receipt.assignment?.title],
            ['Student', [receipt.student?.name, receipt.student?.student_no].filter(Boolean).join(' · ')],
          ].map(([k, v]) => (
            <tr key={k}>
              <th className="w-40 border-b border-black/20 py-2 pr-4 text-left align-top font-medium">{k}</th>
              <td className="break-all border-b border-black/20 py-2 font-mono text-13">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-8 text-13">Verify this receipt at {receipt.verify_url || `${window.location.origin}/verify/${receipt.receipt_code}`}</p>
    </div>,
    document.body,
  )
}

/**
 * A version's receipt (GET /versions/{id}/receipt) in a side sheet, with Print and a link to public verification.
 * Pass `versionId`, or `assignmentId` to show the latest version of the student's submission.
 */
export function ReceiptSheet({ open, onOpenChange, versionId, assignmentId }) {
  const mine = useMySubmission(assignmentId, { enabled: open && !versionId && Boolean(assignmentId) })
  const latest = mine.data?.submission?.versions?.reduce((a, v) => (!a || v.version_no > a.version_no ? v : a), null)
  const id = versionId ?? latest?.id
  const q = useReceipt(id, { enabled: open && Boolean(id) })
  const r = q.data
  const loading = q.isPending && (Boolean(id) || mine.isPending)
  const noVersion = !versionId && mine.isSuccess && !latest
  const error = q.error ?? mine.error

  return (
    <SideSheet
      open={open}
      onOpenChange={onOpenChange}
      icon={ReceiptText}
      title="Submission receipt"
      description="Proof of what you handed in and when. Anyone with the code can verify it."
      footer={
        r ? (
          <SheetActions
            start={
              <Button asChild variant="ghost" icon={ExternalLink}>
                <Link to={`/verify/${r.receipt_code}`} target="_blank" rel="noopener">
                  Verify
                </Link>
              </Button>
            }
          >
            <Button icon={Printer} onClick={printOnly}>
              Print
            </Button>
          </SheetActions>
        ) : null
      }
    >
      {error ? (
        <ErrorState compact description={errorMessage(error)} onRetry={() => (q.error ? q.refetch() : mine.refetch())} />
      ) : noVersion ? (
        <p className="text-sm text-ink-muted">Nothing has been submitted yet, so there is no receipt.</p>
      ) : loading || !r ? (
        <div className="flex flex-col gap-4" role="status" aria-label="Loading receipt">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-[38%_1fr]">
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className={i === 1 ? 'h-9 w-full' : 'h-3.5 w-2/3'} />
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="mb-4 flex items-start gap-3 rounded-lg bg-success-soft px-3.5 py-3 text-sm text-success">
            <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>
              <span className="font-semibold">Receipt issued.</span> <span className="text-ink-muted">The SHA-256 fingerprint changes if even one byte of the file changes.</span>
            </p>
          </div>
          <KeyValueList items={rows(r)} />
          {open ? <PrintableReceipt receipt={r} /> : null}
        </>
      )}
    </SideSheet>
  )
}
