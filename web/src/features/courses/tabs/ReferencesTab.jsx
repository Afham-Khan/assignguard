import { FileText, Library, Trash2, Upload } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { formatCount, formatSmartDate } from '@/core/format'
import { errorMessage } from '@/core/query'
import { ALL_ASSIGNMENTS, useCourseAssignments } from '@/features/assignments/hooks/useAssignments'
import { Alert, Badge, Button, ConfirmDialog, DataTable, Dialog, FileDropzone, IconTile, Input, Select, StatusPill } from '@/shared/ui'
import { useDeleteReference, useReferences, useUploadReference } from '../hooks/useCourses'

/** Mirrors TextExtractor::supportedExtensions on the API. */
const REFERENCE_TYPES = ['pdf', 'docx', 'txt', 'md', 'py', 'java', 'c', 'cpp', 'h', 'js', 'jsx', 'ts', 'php', 'html', 'css', 'sql', 'json']

const DOC_STATUS = {
  pending: { label: 'Processing', tone: 'info' },
  processing: { label: 'Processing', tone: 'info' },
  ready: { label: 'Ready', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
  empty: { label: 'Too short', tone: 'warning' },
}

function UploadReferenceDialog({ open, onOpenChange, courseId }) {
  const upload = useUploadReference(courseId)
  const assignments = useCourseAssignments(courseId, ALL_ASSIGNMENTS, { enabled: open })
  const [file, setFile] = useState(null)
  const [title, setTitle] = useState('')
  const [scope, setScope] = useState('')
  const [progress, setProgress] = useState(undefined)
  const [errors, setErrors] = useState({})

  const close = (v) => {
    if (upload.isPending) return
    onOpenChange(v)
    if (!v) {
      setFile(null)
      setTitle('')
      setScope('')
      setErrors({})
    }
  }

  const scopes = useMemo(
    () => [{ value: '', label: 'Whole course (every assignment)' }, ...(assignments.data?.data ?? []).map((a) => ({ value: String(a.id), label: a.title }))],
    [assignments.data],
  )

  const submit = async () => {
    if (!file) return setErrors({ file: 'Choose a file to upload.' })
    setErrors({})
    setProgress(0)
    try {
      await upload.mutateAsync({ file, title: title.trim() || undefined, assignment_id: scope || undefined, onProgress: setProgress })
      toast.success('Reference uploaded', { description: 'It is checked against submissions once processing finishes.' })
      close(false)
    } catch (err) {
      const e = err.errors ?? {}
      setErrors({ file: e.file?.[0], title: e.title?.[0], assignment_id: e.assignment_id?.[0], banner: err.errors ? null : err.message })
    } finally {
      setProgress(undefined)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={close}
      size="md"
      icon={Upload}
      title="Upload a reference document"
      description="Past solutions, articles or anything students might copy from."
      footer={
        <>
          <Button variant="secondary" onClick={() => close(false)} disabled={upload.isPending}>
            Cancel
          </Button>
          <Button onClick={submit} loading={upload.isPending} icon={Upload}>
            Upload
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5 pb-1">
        {errors.banner ? <Alert tone="danger">{errors.banner}</Alert> : null}
        <FileDropzone
          accept={REFERENCE_TYPES}
          file={file}
          onFileChange={(f) => {
            setFile(f)
            if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, ''))
          }}
          uploading={upload.isPending}
          progress={progress}
          error={errors.file}
          hint="PDF, Word, text, Markdown or source code"
        />
        <Input label="Title" hint="Shown to you in similarity matches." value={title} onChange={(e) => setTitle(e.target.value)} maxLength={190} error={errors.title} />
        <Select label="Check against" options={scopes} value={scope} onValueChange={setScope} error={errors.assignment_id} />
      </div>
    </Dialog>
  )
}

/** Reference documents for this course's similarity checks. */
export function ReferencesTab({ courseId, canManage }) {
  const q = useReferences(courseId)
  const remove = useDeleteReference(courseId)
  const [uploading, setUploading] = useState(false)
  const [deleting, setDeleting] = useState(null)

  const columns = useMemo(
    () => [
      {
        accessorKey: 'title',
        header: 'Document',
        cell: ({ row }) => (
          <span className="flex min-w-0 items-center gap-3">
            <IconTile icon={FileText} tone="neutral" size="sm" className="max-sm:hidden" />
            <span className="min-w-0">
              <span className="block truncate font-medium text-ink">{row.original.title || row.original.original_name}</span>
              <span className="block truncate text-xs text-ink-subtle">{row.original.original_name}</span>
            </span>
          </span>
        ),
      },
      {
        id: 'scope',
        header: 'Checked against',
        accessorFn: (r) => r.assignment?.title ?? 'Whole course',
        cell: ({ row }) => (row.original.assignment ? <span className="block max-w-[22rem] truncate text-ink" title={row.original.assignment.title}>{row.original.assignment.title}</span> : <Badge>Whole course</Badge>),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => {
          const s = DOC_STATUS[row.original.status] ?? { label: row.original.status ?? 'Processing', tone: 'neutral' }
          return (
            <span title={row.original.error ?? undefined}>
              <StatusPill tone={s.tone} size="sm">
                {s.label}
              </StatusPill>
            </span>
          )
        },
      },
      { accessorKey: 'word_count', header: 'Words', meta: { align: 'end', hideBelow: 'md' }, cell: ({ getValue }) => <span className="tabular-nums text-ink-muted">{getValue() ? formatCount(getValue()) : '—'}</span> },
      {
        accessorKey: 'created_at',
        header: 'Added',
        meta: { hideBelow: 'lg' },
        cell: ({ row }) => (
          <span className="block whitespace-nowrap text-ink-muted">
            {formatSmartDate(row.original.created_at)}
            {row.original.uploaded_by ? <span className="block text-xs text-ink-subtle">{row.original.uploaded_by.name}</span> : null}
          </span>
        ),
      },
    ],
    [],
  )

  const uploadButton = canManage ? (
    <Button size="sm" icon={Upload} onClick={() => setUploading(true)}>
      Upload reference
    </Button>
  ) : null

  return (
    <div className="flex flex-col gap-4">
      <Alert tone="info" title="Reference documents are included in similarity checks for this course">
        Every new submission is compared with these files as well as with classmates' work. Matches against a reference show the document title instead of a student.
      </Alert>
      <DataTable
        label="Reference documents"
        title="References"
        total={q.data?.length}
        columns={columns}
        data={q.data}
        loading={q.isPending}
        error={q.error ? errorMessage(q.error) : undefined}
        onRetry={q.refetch}
        search
        searchPlaceholder="Search references"
        actions={uploadButton}
        pagination="client"
        defaultPageSize={10}
        rowActions={canManage ? (r) => [{ label: 'Delete', icon: Trash2, danger: true, onSelect: () => setDeleting(r) }] : undefined}
        empty={{
          icon: Library,
          title: 'No reference documents',
          description: canManage ? 'Upload past solutions or source material to catch copying from outside the class.' : 'The teacher has not added any reference documents.',
          action: uploadButton,
        }}
        getRowId={(r) => String(r.id)}
      />
      {canManage ? (
        <>
          <UploadReferenceDialog open={uploading} onOpenChange={setUploading} courseId={courseId} />
          <ConfirmDialog
            open={Boolean(deleting)}
            onOpenChange={(o) => !o && setDeleting(null)}
            title="Delete this reference?"
            description={deleting ? `"${deleting.title || deleting.original_name}" is removed from similarity checks, together with any matches found against it. This cannot be undone.` : ''}
            confirmLabel="Delete reference"
            loading={remove.isPending}
            onConfirm={() => {
              const target = deleting
              setDeleting(null)
              remove.mutate(target.id, {
                onSuccess: () => toast.success('Reference deleted'),
                onError: (e) => toast.error(e.message),
              })
            }}
          />
        </>
      ) : null}
    </div>
  )
}
