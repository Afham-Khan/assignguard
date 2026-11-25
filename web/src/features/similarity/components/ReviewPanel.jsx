import { Gavel, RotateCcw, ShieldCheck, ShieldX } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { formatSmartDate } from '@/core/format'
import { Avatar, Button, Card, CardBody, CardHeader, ConfirmDialog, StatusPill, Textarea } from '@/shared/ui'
import { useReviewMatch } from '../hooks/useSimilarity'

const HELP = {
  pending: 'Read the highlighted passages, then record a decision. The student’s grade never changes automatically.',
  dismissed: 'Marked as a false positive. It no longer flags these submissions.',
  confirmed: 'Recorded as misconduct. Both submissions stay flagged.',
}

const VERB = { pending: 'reset to pending', dismissed: 'dismissed', confirmed: 'confirmed' }

/** Every decision on this match, newest first (GET similarity/{id} `history`), as a compact timeline. */
function ReviewHistory({ history }) {
  return (
    <div>
      <p className="mb-2 text-xs font-medium text-ink-subtle">History</p>
      <ol className="relative space-y-3 border-l border-line pl-4">
        {history.map((h, i) => (
          <li key={`${h.at}-${i}`} className="relative">
            <span aria-hidden="true" className="absolute -left-[21px] top-1.5 size-2 rounded-full border-2 border-surface bg-ink-subtle" />
            <p className="text-13">
              <span className="font-medium text-ink">{h.reviewer?.name ?? 'A teacher'}</span>{' '}
              <span className="text-ink-muted">
                {VERB[h.status] ?? h.status}
                {h.from && h.from !== h.status && h.status !== 'pending' ? ` (was ${h.from})` : ''} · {formatSmartDate(h.at)}
              </span>
            </p>
            {h.note ? <p className="mt-0.5 line-clamp-3 whitespace-pre-wrap text-13 text-ink-muted">{h.note}</p> : null}
          </li>
        ))}
      </ol>
    </div>
  )
}

/** Decision for one match: dismiss (false positive), confirm (note required), or back to pending. */
export function ReviewPanel({ match, canReview = true }) {
  const review = useReviewMatch(match.id)
  const [note, setNote] = useState('')
  const [noteError, setNoteError] = useState(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const status = match.review_status

  const send = (next, success) =>
    review.mutate(
      { status: next, note: note.trim() || null },
      {
        onSuccess: () => {
          toast.success(success)
          setNote('')
          setNoteError(null)
          setConfirmOpen(false)
        },
        onError: (e) => {
          setConfirmOpen(false)
          if (e.errors?.note) setNoteError(e.errors.note[0])
          else toast.error(e.message)
        },
      },
    )

  const askConfirm = () => {
    if (!note.trim()) {
      setNoteError('Add a note explaining why this match is confirmed.')
      document.getElementById('review-note')?.focus()
      return
    }
    setConfirmOpen(true)
  }

  return (
    <Card>
      <CardHeader title="Review" icon={Gavel} actions={<StatusPill status={status} />} />
      <CardBody className="space-y-4">
        <p className="text-13 text-ink-muted">{HELP[status]}</p>
        {match.reviewed_at ? (
          <div className="rounded-lg border border-line bg-surface-sunk p-3">
            <div className="flex items-center gap-2">
              {match.reviewer ? <Avatar name={match.reviewer.name} size="xs" /> : null}
              <p className="min-w-0 flex-1 truncate text-13">
                <span className="font-medium text-ink">{match.reviewer?.name ?? 'A teacher'}</span>{' '}
                <span className="text-ink-muted">
                  {status === 'pending' ? 'reset to pending' : status} · {formatSmartDate(match.reviewed_at)}
                </span>
              </p>
            </div>
            {match.review_note ? <p className="mt-2 whitespace-pre-wrap text-13 text-ink">{match.review_note}</p> : null}
          </div>
        ) : null}
        {match.history?.length > 1 ? <ReviewHistory history={match.history} /> : null}
        {canReview ? (
          <>
            <Textarea
              id="review-note"
              label="Note"
              rows={3}
              maxLength={2000}
              showCount
              value={note}
              onChange={(e) => {
                setNote(e.target.value)
                if (noteError) setNoteError(null)
              }}
              placeholder={status === 'pending' ? 'What did you find? Required to confirm.' : 'Why are you changing the decision?'}
              error={noteError}
              hint="Saved with the decision and shown to other staff."
            />
            <div className="grid gap-2 sm:grid-cols-2">
              <Button variant="secondary" icon={ShieldCheck} disabled={status === 'dismissed' || review.isPending} loading={review.isPending && review.variables?.status === 'dismissed'} onClick={() => send('dismissed', 'Match dismissed.')}>
                Dismiss
              </Button>
              <Button variant="danger-soft" icon={ShieldX} disabled={status === 'confirmed' || review.isPending} onClick={askConfirm}>
                Confirm
              </Button>
            </div>
            {status !== 'pending' ? (
              <Button variant="ghost" size="sm" icon={RotateCcw} fullWidth loading={review.isPending && review.variables?.status === 'pending'} disabled={review.isPending} onClick={() => send('pending', 'Moved back to pending.')}>
                Reset to pending
              </Button>
            ) : null}
          </>
        ) : null}
      </CardBody>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        icon={ShieldX}
        title="Confirm misconduct?"
        description="This records the match as confirmed copying, with your note, in the audit log. Both submissions stay flagged. You can reset it to pending later."
        confirmLabel="Confirm misconduct"
        loading={review.isPending}
        onConfirm={() => send('confirmed', 'Match confirmed.')}
      >
        <blockquote className="rounded-lg border border-line bg-surface-sunk px-3 py-2 text-13 text-ink">{note}</blockquote>
      </ConfirmDialog>
    </Card>
  )
}
