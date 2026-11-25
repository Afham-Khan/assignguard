import { ArrowRight, ShieldCheck, ShieldQuestion, ShieldX } from 'lucide-react'
import { useId, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { formatDateTime, formatRelative } from '@/core/format'
import { errorMessage } from '@/core/query'
import { Logo } from '@/shared/brand/Logo'
import { cn } from '@/shared/lib/cn'
import { Reveal } from '@/shared/motion'
import { Alert } from '@/shared/ui/Alert'
import { Badge } from '@/shared/ui/Badge'
import { Button, CONTROL_HEIGHT } from '@/shared/ui/Button'
import { Card } from '@/shared/ui/Card'
import { CopyButton } from '@/shared/ui/CopyButton'
import { ErrorState } from '@/shared/ui/ErrorState'
import { controlClass, describedBy, Field } from '@/shared/ui/Field'
import { IconTile } from '@/shared/ui/IconTile'
import { KeyValueList } from '@/shared/ui/KeyValueList'
import { Skeleton } from '@/shared/ui/Skeleton'
import { formatBody, receiptBody, toReceiptCode, useVerifyReceipt } from './hooks/useReceipt'

function CodeForm({ initial }) {
  const navigate = useNavigate()
  const id = useId()
  const [body, setBody] = useState(initial)
  const [error, setError] = useState(null)

  const onSubmit = (e) => {
    e.preventDefault()
    if (body.length !== 8) {
      setError('Enter all 8 characters after AG-.')
      return
    }
    setError(null)
    navigate(`/verify/${toReceiptCode(body)}`)
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-start">
      <Field id={id} label="Receipt code" error={error} hint={error ? undefined : 'Printed on the receipt, e.g. AG-7Q2F-KD9M.'} className="flex-1">
        <div className="relative">
          <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-base tracking-[0.08em] text-ink-subtle sm:text-sm">
            AG-
          </span>
          <input
            id={id}
            value={formatBody(body)}
            onChange={(e) => {
              setBody(receiptBody(e.target.value))
              if (error) setError(null)
            }}
            onPaste={(e) => {
              const text = e.clipboardData?.getData('text')
              if (!text) return
              e.preventDefault()
              setBody(receiptBody(text))
              setError(null)
            }}
            placeholder="XXXX-XXXX"
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            inputMode="text"
            maxLength={9}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy(id, error, error ? undefined : 'hint')}
            className={cn(controlClass(Boolean(error)), CONTROL_HEIGHT.lg, 'pl-[46px] font-mono sm:pl-[41px] text-base uppercase tracking-[0.08em] placeholder:tracking-[0.08em] sm:text-sm')}
          />
        </div>
      </Field>
      <Button type="submit" size="lg" iconEnd={ArrowRight} className="sm:mt-[26px]">
        Verify
      </Button>
    </form>
  )
}

function ResultSkeleton() {
  return (
    <div role="status" aria-label="Checking receipt" className="px-5 py-5 sm:px-6">
      <div className="flex items-center gap-3">
        <Skeleton className="size-11 rounded-xl" />
        <div className="flex-1">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="mt-2 h-3 w-64 max-w-full" />
        </div>
      </div>
      <div className="mt-5 flex flex-col gap-3">
        {[0, 1, 2, 3, 4].map((i) => (
          <Skeleton key={i} className="h-4 w-full" />
        ))}
      </div>
    </div>
  )
}

function Verified({ receipt }) {
  return (
    <Reveal className="px-5 py-5 sm:px-6">
      <div className="flex items-start gap-3.5">
        <IconTile icon={ShieldCheck} tone="success" size="lg" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-lg font-semibold text-ink">Receipt verified</h2>
            <Badge tone="success" size="sm">
              Genuine
            </Badge>
          </div>
          <p className="mt-0.5 text-13 text-ink-muted">This code matches a submission recorded by AssignGuard.</p>
        </div>
      </div>
      <KeyValueList
        className="mt-4"
        items={[
          {
            label: 'Receipt code',
            value: (
              <span className="flex items-center gap-1">
                <span className="font-mono text-13 font-medium">{receipt.receipt_code}</span>
                <CopyButton value={receipt.receipt_code} label="Copy receipt code" />
              </span>
            ),
          },
          {
            label: 'Course',
            value: (
              <>
                <span className="font-medium">{receipt.course?.code}</span>
                {receipt.course?.title ? <span className="text-ink-muted"> · {receipt.course.title}</span> : null}
              </>
            ),
          },
          { label: 'Assignment', value: receipt.assignment?.title },
          {
            label: 'Student',
            value: (
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{receipt.student_initials}</span>
                <span className="text-13 text-ink-subtle">Initials only, for privacy</span>
              </span>
            ),
          },
          {
            label: 'Submitted',
            value: (
              <time dateTime={receipt.submitted_at}>
                {formatDateTime(receipt.submitted_at)} <span className="text-ink-muted">· {formatRelative(receipt.submitted_at)}</span>
              </time>
            ),
          },
          { label: 'Version', value: `Version ${receipt.version_no}` },
          {
            label: 'SHA-256',
            value: (
              <span className="flex items-start gap-1">
                <code className="min-w-0 flex-1 break-all pt-1 font-mono text-xs leading-relaxed text-ink">{receipt.sha256}</code>
                <CopyButton value={receipt.sha256} label="Copy SHA-256 hash" />
              </span>
            ),
          },
        ]}
      />
      <p className="mt-4 rounded-lg bg-surface-sunk px-3.5 py-3 text-13 leading-relaxed text-ink-muted">
        To check a file, compute its SHA-256 hash and compare it with the one above. Any change to the file gives a different hash.
      </p>
    </Reveal>
  )
}

function NotFound({ code }) {
  return (
    <Reveal className="flex items-start gap-3.5 px-5 py-5 sm:px-6">
      <IconTile icon={ShieldX} tone="danger" size="lg" />
      <div className="min-w-0">
        <h2 className="font-display text-lg font-semibold text-ink">No matching submission</h2>
        <p className="mt-0.5 text-13 leading-relaxed text-ink-muted">
          Nothing was recorded under <span className="font-mono font-medium text-ink">{code}</span>. Check the code on the receipt: it uses letters A–Z (no I or O) and digits 2–9.
        </p>
      </div>
    </Reveal>
  )
}

function Result({ code }) {
  const q = useVerifyReceipt(code)
  if (q.isPending) return <ResultSkeleton />
  if (q.isError) {
    if (q.error.status === 404) return <NotFound code={code} />
    if (q.error.status === 429)
      return (
        <div className="px-5 py-5 sm:px-6">
          <Alert tone="warning" title="Too many checks">
            Wait a minute, then try again.
          </Alert>
        </div>
      )
    return <ErrorState compact title="Couldn't check this receipt" description={errorMessage(q.error)} onRetry={() => q.refetch()} retrying={q.isFetching} />
  }
  return <Verified receipt={q.data} />
}

/** Public receipt verification: /verify and /verify/:code. No sign-in; shows no file contents or student names. */
export default function VerifyReceiptPage() {
  const { code: raw } = useParams()
  const body = receiptBody(raw ?? '')
  const code = body.length === 8 ? toReceiptCode(body) : null

  return (
    <div className="min-screen-h flex flex-col bg-canvas px-4 pb-safe pt-safe sm:px-6">
      <div className="mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-center py-10 sm:py-16">
        <Reveal>
          <div className="mb-8 flex justify-center">
            <Link to="/" className="inline-flex items-center rounded-md coarse:min-h-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-4 focus-visible:ring-offset-canvas" aria-label="AssignGuard home">
              <Logo />
            </Link>
          </div>
          <Card className="overflow-hidden">
            <div className="px-5 pb-5 pt-6 sm:px-6">
              <h1 className="font-display text-xl font-semibold tracking-[-0.01em] text-ink">Verify a submission receipt</h1>
              <p className="mt-1 text-sm text-ink-muted">Check that a receipt is genuine and see when the work was submitted.</p>
              <div className="mt-5">
                <CodeForm key={raw ?? ''} initial={body} />
              </div>
            </div>
            <div className="border-t border-line" aria-live="polite">
              {code ? (
                <Result code={code} />
              ) : raw ? (
                <div className="flex items-start gap-3.5 px-5 py-5 sm:px-6">
                  <IconTile icon={ShieldQuestion} tone="warning" size="lg" />
                  <div>
                    <h2 className="font-display text-lg font-semibold text-ink">That isn't a full receipt code</h2>
                    <p className="mt-0.5 text-13 text-ink-muted">Receipt codes look like AG-7Q2F-KD9M.</p>
                  </div>
                </div>
              ) : (
                <p className="bg-surface-sunk px-5 py-4 text-13 leading-relaxed text-ink-muted sm:px-6">
                  Verification proves a receipt exists. It never shows the file or the student's name.
                </p>
              )}
            </div>
          </Card>
          <p className="mt-6 text-center text-13 text-ink-muted">
            Have an account?{' '}
            <Link to="/login" className="inline-flex items-center rounded font-medium text-action underline-offset-4 hover:underline coarse:min-h-11">
              Sign in
            </Link>
          </p>
        </Reveal>
      </div>
    </div>
  )
}
