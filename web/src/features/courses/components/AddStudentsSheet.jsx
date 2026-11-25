import { FileSpreadsheet, Mail, UserPlus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Alert, Button, DataTable, FileDropzone, FigureStrip, SegmentedControl, SheetActions, SideSheet, StatusPill, Textarea } from '@/shared/ui'
import { useAddStudents, useImportStudents } from '../hooks/useCourses'

const RESULT = {
  enrolled: { label: 'Enrolled', tone: 'success' },
  created: { label: 'Account created', tone: 'success' },
  already_enrolled: { label: 'Already enrolled', tone: 'neutral' },
  not_found: { label: 'No account', tone: 'warning' },
  not_student: { label: 'Not a student', tone: 'warning' },
  invalid: { label: 'Invalid', tone: 'danger' },
}

const splitEmails = (text) =>
  Array.from(
    new Set(
      text
        .split(/[\s,;]+/)
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    ),
  )

const resultColumns = [
  {
    accessorKey: 'email',
    header: 'Email',
    cell: ({ row }) => (
      <span className="block min-w-0">
        <span className="block truncate font-medium text-ink">{row.original.email || '—'}</span>
        {row.original.row ? <span className="block text-xs text-ink-subtle">CSV row {row.original.row}</span> : null}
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
  { accessorKey: 'message', header: 'Details', meta: { hideBelow: 'md' }, cell: ({ getValue }) => <span className="text-13 text-ink-muted">{getValue()}</span> },
]

function Results({ result }) {
  const s = result.summary ?? {}
  return (
    <div className="flex flex-col gap-4">
      <FigureStrip
        variant="strip"
        items={[
          { label: 'Enrolled', value: s.enrolled ?? 0, tone: 'success', emphasis: true },
          { label: 'New accounts', value: s.created ?? 0 },
          { label: 'Skipped', value: s.skipped ?? 0, tone: 'warning', emphasis: Boolean(s.skipped) },
        ]}
      />
      {s.created ? <Alert tone="info">New accounts were emailed a link to set their password.</Alert> : null}
      <DataTable
        label="Import results"
        variant="card"
        columns={resultColumns}
        data={result.results ?? []}
        pagination="client"
        defaultPageSize={10}
        viewControls={false}
        getRowId={(r, i) => `${r.email}-${r.row ?? i}`}
      />
    </div>
  )
}

/** Add students by pasted emails or a CSV (name, email, student_no). Shows a per-row result table from the API. */
export function AddStudentsSheet({ open, onOpenChange, courseId }) {
  const [mode, setMode] = useState('emails')
  const [text, setText] = useState('')
  const [file, setFile] = useState(null)
  const [progress, setProgress] = useState(undefined)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)
  const add = useAddStudents(courseId)
  const importCsv = useImportStudents(courseId)
  const busy = add.isPending || importCsv.isPending
  const emails = useMemo(() => splitEmails(text), [text])

  useEffect(() => {
    if (open) return
    const t = setTimeout(() => {
      setText('')
      setFile(null)
      setResult(null)
      setError(null)
      setProgress(undefined)
    }, 250)
    return () => clearTimeout(t)
  }, [open])

  const done = (res) => {
    setResult(res)
    const s = res.summary ?? {}
    toast.success(`${s.enrolled ?? 0} enrolled`, { description: s.skipped ? `${s.skipped} skipped — see the results.` : undefined })
  }

  const submit = async () => {
    setError(null)
    try {
      if (mode === 'emails') {
        if (!emails.length) return setError('Paste at least one email address.')
        done(await add.mutateAsync(emails))
      } else {
        if (!file) return setError('Choose a CSV file.')
        setProgress(0)
        done(await importCsv.mutateAsync({ file, onProgress: setProgress }))
      }
    } catch (err) {
      const first = err.errors ? Object.values(err.errors)[0]?.[0] : null
      setError(first ?? err.message)
    } finally {
      setProgress(undefined)
    }
  }

  return (
    <SideSheet
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      icon={UserPlus}
      title="Add students"
      description="Existing student accounts are enrolled straight away."
      footer={
        result ? (
          <SheetActions
            start={
              <Button
                variant="ghost"
                onClick={() => {
                  setResult(null)
                  setText('')
                  setFile(null)
                }}
              >
                Add more
              </Button>
            }
          >
            <Button onClick={() => onOpenChange(false)}>Done</Button>
          </SheetActions>
        ) : (
          <SheetActions
            start={
              <Button variant="ghost" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
            }
          >
            <Button onClick={submit} loading={busy} icon={UserPlus}>
              {mode === 'emails' ? (emails.length ? `Add ${emails.length} ${emails.length === 1 ? 'student' : 'students'}` : 'Add students') : 'Import CSV'}
            </Button>
          </SheetActions>
        )
      }
    >
      {result ? (
        <Results result={result} />
      ) : (
        <div className="flex flex-col gap-5">
          <SegmentedControl
            aria-label="How to add students"
            fullWidth
            value={mode}
            onValueChange={(v) => {
              setMode(v)
              setError(null)
            }}
            options={[
              { value: 'emails', label: 'Paste emails', icon: Mail },
              { value: 'csv', label: 'Upload CSV', icon: FileSpreadsheet },
            ]}
          />
          {error ? <Alert tone="danger">{error}</Alert> : null}
          {mode === 'emails' ? (
            <Textarea
              label="Student emails"
              hint={emails.length ? `${emails.length} unique ${emails.length === 1 ? 'address' : 'addresses'} · separate with commas, spaces or new lines` : 'One per line, or separated with commas. Up to 200 at a time.'}
              rows={8}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={'ayesha@uni.edu\nbilal@uni.edu'}
              spellCheck={false}
              className="font-mono text-13"
            />
          ) : (
            <div className="flex flex-col gap-3">
              <FileDropzone accept={['csv', 'txt']} maxMb={2} file={file} onFileChange={setFile} uploading={importCsv.isPending} progress={progress} label="Choose a CSV file" />
              <div className="rounded-lg border border-line bg-surface-sunk px-4 py-3 text-13 text-ink-muted">
                <p className="font-medium text-ink">Columns: name, email, student_no</p>
                <p className="mt-1">A header row is required. Students without an account get one and are emailed a link to set their password.</p>
                <pre className="mt-2 overflow-x-auto rounded-md bg-surface px-3 py-2 font-mono text-xs text-ink ring-1 ring-line">
                  {'name,email,student_no\nAyesha Khan,ayesha@uni.edu,FA23-BSE-031'}
                </pre>
              </div>
            </div>
          )}
        </div>
      )}
    </SideSheet>
  )
}
