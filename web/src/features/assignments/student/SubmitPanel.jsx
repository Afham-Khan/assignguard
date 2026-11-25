import { CheckCircle2, FileStack, Hourglass, Lock, Paperclip, ReceiptText, RotateCcw, ScanSearch, Upload, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { toast } from 'sonner'
import { formatDateTime, formatScore } from '@/core/format'
import { useSubmit } from '@/features/submissions/hooks/useSubmissions'
import { Alert, Badge, Button, Card, CardHeader, CopyButton, FileDropzone, Skeleton, Textarea } from '@/shared/ui'
import { BLOCKED, latePolicyText } from '../assignmentStatus'

function Rule({ icon: Icon, label, children }) {
  return (
    <li className="flex gap-3 px-5 py-3">
      <Icon className="mt-0.5 size-4 shrink-0 text-ink-subtle" aria-hidden="true" />
      <div className="min-w-0">
        <p className="text-xs font-medium text-ink-subtle">{label}</p>
        <div className="mt-0.5 text-sm text-ink">{children}</div>
      </div>
    </li>
  )
}

/** The submission rules in words: file types, size, attempts, late policy, similarity. */
export function RulesCard({ assignment: a, mine, className }) {
  const left = mine?.attempts_left
  return (
    <Card className={className}>
      <CardHeader title="Rules" />
      <ul className="divide-y divide-line">
        <Rule icon={Paperclip} label="Accepted files">
          <span className="flex flex-wrap gap-1.5">
            {(a.allowed_extensions ?? []).map((e) => (
              <Badge key={e} size="sm" mono>
                .{e}
              </Badge>
            ))}
            <span className="text-13 text-ink-muted">up to {a.max_file_mb} MB</span>
          </span>
        </Rule>
        <Rule icon={FileStack} label="Attempts">
          {mine ? (
            <>
              <span className="font-semibold tabular-nums">{left}</span> of {a.max_attempts} left
              <span className="block text-13 text-ink-muted">Each upload is a new version. Your latest version is graded.</span>
            </>
          ) : (
            <Skeleton className="h-4 w-24" />
          )}
        </Rule>
        <Rule icon={Hourglass} label="Late policy">
          {latePolicyText(a)}
          {a.late_until && Number(a.late_penalty_per_day) > 0 ? (
            <span className="block text-13 text-ink-muted">Each started day after the due time counts as one day late.</span>
          ) : null}
        </Rule>
        {a.similarity_enabled ? (
          <Rule icon={ScanSearch} label="Similarity check">
            Your file is compared with classmates' submissions and reference material.
            {a.show_similarity_to_students ? <span className="block text-13 text-ink-muted">You will see your own score once it has been checked.</span> : null}
          </Rule>
        ) : null}
      </ul>
    </Card>
  )
}

const FILE_CODES = ['file-type-not-allowed', 'file-too-large', 'empty-file']

/** Receipt summary right after a successful upload. */
function Success({ version, onReceipt, onAnother, canAnother }) {
  return (
    <div className="px-5 py-5">
      <div className="flex items-start gap-3">
        <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-success-soft text-success">
          <CheckCircle2 className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="font-display text-base font-semibold text-ink">Submitted · version {version.version_no}</p>
          <p className="text-13 text-ink-muted">{formatDateTime(version.submitted_at)}</p>
        </div>
      </div>
      <dl className="mt-4 rounded-lg border border-line bg-surface-sunk">
        <div className="flex items-center justify-between gap-2 border-b border-line px-3.5 py-2.5">
          <div className="min-w-0">
            <dt className="text-xs text-ink-subtle">Receipt code</dt>
            <dd className="font-mono text-base font-semibold tracking-wide text-ink">{version.receipt_code}</dd>
          </div>
          <CopyButton value={version.receipt_code} label="Copy receipt code" />
        </div>
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
          <div className="min-w-0">
            <dt className="text-xs text-ink-subtle">SHA-256</dt>
            <dd className="truncate font-mono text-13 text-ink" title={version.sha256}>
              {version.sha256}
            </dd>
          </div>
          <CopyButton value={version.sha256} label="Copy SHA-256" />
        </div>
      </dl>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button icon={ReceiptText} onClick={onReceipt} className="flex-1">
          View receipt
        </Button>
        {canAnother ? (
          <Button variant="secondary" icon={RotateCcw} onClick={onAnother} className="flex-1">
            New version
          </Button>
        ) : null}
      </div>
    </div>
  )
}

/**
 * Upload panel: drop a file, add a note, watch the progress, get a receipt. Blocked states are explained from
 * `blocked_reason`; business errors from the API land on the file (type/size) or in a banner.
 */
export function SubmitPanel({ assignment: a, mine, minePending, onReceipt }) {
  const submit = useSubmit(a.id, a.course_id)
  const [file, setFile] = useState(null)
  const [note, setNote] = useState('')
  const [progress, setProgress] = useState(undefined)
  const [fileError, setFileError] = useState(null)
  const [noteError, setNoteError] = useState(null)
  const [banner, setBanner] = useState(null)
  const [done, setDone] = useState(null)
  const abortRef = useRef(null)
  const submitted = Boolean(mine?.submission?.attempts)

  const go = async () => {
    if (!file) return setFileError('Choose a file first.')
    setBanner(null)
    setFileError(null)
    setNoteError(null)
    setProgress(0)
    const ctrl = new AbortController()
    abortRef.current = ctrl
    try {
      const res = await submit.mutateAsync({ file, note, onProgress: setProgress, signal: ctrl.signal })
      setDone(res.version)
      setFile(null)
      setNote('')
      toast.success('Submitted', { description: `Receipt ${res.version.receipt_code}` })
    } catch (err) {
      if (err.status === 0 && !err.code) return
      if (FILE_CODES.includes(err.code)) setFileError(err.message)
      else if (err.errors?.file || err.errors?.note) {
        setFileError(err.errors.file?.[0] ?? null)
        setNoteError(err.errors.note?.[0] ?? null)
      } else if (BLOCKED[err.code]) setBanner({ tone: 'warning', title: BLOCKED[err.code].title, text: err.message })
      else if (err.status === 429) setBanner({ tone: 'warning', title: 'Too many uploads', text: 'Wait a minute, then try again.' })
      else setBanner({ tone: 'danger', title: "Couldn't submit", text: err.message })
    } finally {
      setProgress(undefined)
      abortRef.current = null
    }
  }

  let body
  if (minePending) {
    body = (
      <div className="flex flex-col gap-3 px-5 py-5">
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-9 w-full" />
      </div>
    )
  } else if (done) {
    body = (
      <Success
        version={done}
        onReceipt={() => onReceipt(done.id)}
        canAnother={Boolean(mine?.can_submit)}
        onAnother={() => {
          setDone(null)
          submit.reset()
        }}
      />
    )
  } else if (mine && !mine.can_submit) {
    const b = BLOCKED[mine.blocked_reason] ?? { title: 'Submissions are closed', text: 'You cannot upload a new version right now.' }
    const latest = mine.submission?.versions?.[mine.submission.versions.length - 1]
    body = (
      <div className="flex flex-col gap-4 px-5 py-5">
        <div className="flex items-start gap-3">
          <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-hover text-ink-muted ring-1 ring-inset ring-line">
            <Lock className="size-[18px]" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-base font-semibold text-ink">{b.title}</p>
            <p className="mt-0.5 text-13 text-ink-muted">{b.text}</p>
          </div>
        </div>
        {latest ? (
          <Button variant="secondary" icon={ReceiptText} onClick={() => onReceipt(latest.id)}>
            Receipt for version {latest.version_no}
          </Button>
        ) : null}
      </div>
    )
  } else {
    const uploading = submit.isPending
    body = (
      <div className="flex flex-col gap-4 px-5 py-5">
        {banner ? (
          <Alert tone={banner.tone} title={banner.title}>
            {banner.text}
          </Alert>
        ) : null}
        {a.is_past_due && !banner ? (
          <Alert tone="warning" title="This upload will count as late">
            {latePolicyText(a)}
          </Alert>
        ) : null}
        {submitted && !banner ? (
          <p className="text-13 text-ink-muted">
            You have handed in {mine.submission.attempts} {mine.submission.attempts === 1 ? 'version' : 'versions'}. A new upload replaces it as the graded version.
          </p>
        ) : null}
        <FileDropzone
          accept={a.allowed_extensions}
          maxMb={a.max_file_mb}
          file={file}
          onFileChange={(f) => {
            setFile(f)
            setFileError(null)
          }}
          uploading={uploading}
          progress={progress}
          error={fileError}
          label={submitted ? 'Choose the new version' : 'Choose your file'}
        />
        <Textarea
          label="Note to your teacher"
          hint="Optional. Saved with this version."
          rows={3}
          maxLength={1000}
          showCount
          value={note}
          onChange={(e) => setNote(e.target.value)}
          error={noteError}
          disabled={uploading}
        />
        <div className="flex gap-2">
          {uploading ? (
            <Button variant="secondary" icon={X} onClick={() => abortRef.current?.abort()}>
              Cancel
            </Button>
          ) : null}
          <Button icon={Upload} fullWidth loading={uploading} disabled={!file} onClick={go} className="flex-1">
            {uploading ? `Uploading${progress !== undefined ? ` ${progress}%` : ''}` : submitted ? 'Submit new version' : 'Submit'}
          </Button>
        </div>
        {mine ? (
          <p className="text-center text-xs text-ink-subtle">
            {mine.attempts_left} of {a.max_attempts} {a.max_attempts === 1 ? 'attempt' : 'attempts'} left · graded out of {formatScore(a.max_points)}
          </p>
        ) : null}
      </div>
    )
  }

  return (
    <Card>
      <CardHeader title={submitted ? 'Your submission' : 'Submit your work'} />
      {body}
    </Card>
  )
}
