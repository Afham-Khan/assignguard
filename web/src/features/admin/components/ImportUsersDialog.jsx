import { Download, FileSpreadsheet, Upload } from 'lucide-react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Alert, Button, DataTable, Dialog, FigureStrip, FileDropzone, StatusPill } from '@/shared/ui'
import { useImportUsers } from '../hooks/useAdmin'

const TEMPLATE = 'name,email,role,student_no\nAyesha Khan,ayesha.khan@uni.edu,student,FA23-BSE-031\nDr. Imran Malik,imran.malik@uni.edu,teacher,\n'

const RESULT = {
  created: { label: 'Created', tone: 'success' },
  exists: { label: 'Already exists', tone: 'neutral' },
  invalid: { label: 'Invalid', tone: 'danger' },
}

const downloadTemplate = () => {
  const href = URL.createObjectURL(new Blob([TEMPLATE], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = href
  a.download = 'assignguard-users-template.csv'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

const resultColumns = [
  { accessorKey: 'row', header: 'Row', meta: { align: 'end', hideInCard: true }, cell: ({ getValue }) => <span className="tabular-nums text-ink-muted">{getValue()}</span> },
  {
    accessorKey: 'email',
    header: 'Email',
    cell: ({ row }) => (
      <span className="block min-w-0">
        <span className="block truncate font-medium text-ink">{row.original.email || '—'}</span>
        <span className="block text-xs text-ink-subtle sm:hidden">CSV row {row.original.row}</span>
      </span>
    ),
  },
  {
    accessorKey: 'status',
    header: 'Result',
    cell: ({ getValue }) => {
      const r = RESULT[getValue()] ?? { label: getValue(), tone: 'neutral' }
      return (
        <StatusPill tone={r.tone} size="sm">
          {r.label}
        </StatusPill>
      )
    },
  },
  { accessorKey: 'message', header: 'Details', cell: ({ getValue }) => <span className="text-13 text-ink-muted">{getValue()}</span> },
]

/** CSV import (name, email, role, student_no): drop a file, then read a per-row result table. Existing emails are never overwritten. */
export function ImportUsersDialog({ open, onOpenChange }) {
  const [file, setFile] = useState(null)
  const [progress, setProgress] = useState(undefined)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)
  const importCsv = useImportUsers()

  useEffect(() => {
    if (open) return undefined
    const t = setTimeout(() => {
      setFile(null)
      setResult(null)
      setError(null)
      setProgress(undefined)
    }, 250)
    return () => clearTimeout(t)
  }, [open])

  const submit = async () => {
    if (!file) return setError('Choose a CSV file first.')
    setError(null)
    setProgress(0)
    try {
      const res = await importCsv.mutateAsync({ file, onProgress: setProgress })
      setResult(res)
      const s = res.summary ?? {}
      toast.success(`${s.created ?? 0} ${s.created === 1 ? 'account' : 'accounts'} created`, { description: s.skipped ? `${s.skipped} skipped — see the results.` : undefined })
    } catch (err) {
      const first = err.errors ? Object.values(err.errors)[0]?.[0] : null
      setError(first ?? err.message)
    } finally {
      setProgress(undefined)
    }
  }

  const s = result?.summary ?? {}

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      size={result ? 'xl' : 'md'}
      icon={FileSpreadsheet}
      title={result ? 'Import finished' : 'Import users from CSV'}
      description={result ? 'Each row of the file and what happened to it.' : 'Create many accounts at once. Everyone gets an email to set their password.'}
      footer={
        result ? (
          <>
            <Button
              variant="secondary"
              onClick={() => {
                setResult(null)
                setFile(null)
              }}
            >
              Import another file
            </Button>
            <Button onClick={() => onOpenChange(false)}>Done</Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={() => onOpenChange(false)} disabled={importCsv.isPending}>
              Cancel
            </Button>
            <Button icon={Upload} onClick={submit} loading={importCsv.isPending} disabled={!file}>
              Import
            </Button>
          </>
        )
      }
    >
      {result ? (
        <div className="flex flex-col gap-4 pb-2">
          <FigureStrip
            variant="strip"
            items={[
              { label: 'Rows read', value: s.total ?? 0 },
              { label: 'Created', value: s.created ?? 0, tone: 'success', emphasis: true },
              { label: 'Skipped', value: s.skipped ?? 0, tone: 'warning', emphasis: Boolean(s.skipped) },
            ]}
          />
          {s.skipped ? <Alert tone="warning">Skipped rows were not changed. Fix them in the file and import it again — rows that were created will show as “Already exists”.</Alert> : null}
          <DataTable
            label="Import results"
            variant="card"
            columns={resultColumns}
            data={result.results ?? []}
            pagination="client"
            defaultPageSize={10}
            viewControls={false}
            getRowId={(r) => `${r.row}-${r.email}`}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-4 pb-2">
          {error ? <Alert tone="danger">{error}</Alert> : null}
          <FileDropzone accept={['csv', 'txt']} maxMb={2} file={file} onFileChange={setFile} uploading={importCsv.isPending} progress={progress} label="Choose a CSV file" />
          <div className="rounded-lg border border-line bg-surface-sunk px-4 py-3 text-13 text-ink-muted">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium text-ink">Columns: name, email, role, student_no</p>
              <Button variant="ghost" size="sm" icon={Download} onClick={downloadTemplate}>
                Download template
              </Button>
            </div>
            <p className="mt-1">A header row is required. Role is student, teacher or admin; student_no is only kept for students. Existing emails are skipped, never overwritten.</p>
            <pre className="mt-2 overflow-x-auto rounded-md bg-surface px-3 py-2 font-mono text-xs text-ink ring-1 ring-line">{TEMPLATE.trim()}</pre>
          </div>
        </div>
      )}
    </Dialog>
  )
}
