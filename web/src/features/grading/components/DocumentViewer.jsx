import { useQueryClient } from '@tanstack/react-query'
import { Download, FileWarning, RefreshCw, ScanSearch, WrapText } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { formatCount, formatFileSize, formatSmartDate } from '@/core/format'
import { errorMessage } from '@/core/query'
import { SimilarityCell } from '@/features/assignments/teacher/SubmissionsTab'
import { similarityApi, similarityKeys } from '@/features/similarity/hooks/useSimilarity'
import { downloadVersion } from '@/features/submissions/hooks/useSubmissions'
import { cn } from '@/shared/lib/cn'
import { Button, EmptyState, ErrorState, IconButton, Select, SkeletonText } from '@/shared/ui'
import { useVersionText } from '../hooks/useGrading'

/** Left side of grading: similarity strip, version switcher, the extracted text. */
export function DocumentViewer({ submission: s, assignment: a }) {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const versions = s.versions?.length ? s.versions : s.current_version ? [s.current_version] : []
  const [versionId, setVersionId] = useState(s.current_version?.id ?? versions[versions.length - 1]?.id)
  const [wrap, setWrap] = useState(true)
  const [opening, setOpening] = useState(false)
  const version = versions.find((v) => v.id === versionId) ?? s.current_version
  const text = useVersionText(versionId)
  const mono = a.kind === 'code'
  const t = text.data

  const openCompare = async () => {
    setOpening(true)
    const params = { search: s.student?.student_no || s.student?.name, per_page: 10 }
    try {
      const res = await qc.fetchQuery({ queryKey: similarityKeys.pairs(a.id, params), queryFn: ({ signal }) => similarityApi.pairs(a.id, params, signal) })
      const top = (res.data ?? []).find((m) => m.submission_a?.id === s.id || m.submission_b?.id === s.id)
      if (top) navigate(`/similarity/${top.id}`)
      else toast('No matched pair found for this submission.')
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setOpening(false)
    }
  }

  return (
    <section aria-label="Submitted document" className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-card lg:h-full">
      {s.similarity ? (
        <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-2.5', s.similarity.flagged ? 'bg-danger-soft' : 'bg-surface-sunk')}>
          <span className="text-13 font-medium text-ink-muted">Similarity</span>
          <SimilarityCell similarity={s.similarity} threshold={a.similarity_threshold ?? 40} />
          {s.similarity.flagged ? <span className="text-13 text-danger">Flagged for review</span> : null}
          {s.similarity.flagged || Number(s.similarity.score) > 0 ? (
            <Button size="sm" variant={s.similarity.flagged ? 'secondary' : 'ghost'} icon={ScanSearch} loading={opening} onClick={openCompare} className="ml-auto">
              Open compare
            </Button>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
        {versions.length > 1 ? (
          <Select
            aria-label="Version"
            size="sm"
            className="w-auto min-w-[150px]"
            value={String(versionId)}
            onValueChange={(v) => setVersionId(Number(v))}
            options={versions.map((v) => ({ value: String(v.id), label: `Version ${v.version_no}${v.id === s.current_version?.id ? ' (graded)' : ''}`, hint: formatSmartDate(v.submitted_at) }))}
          />
        ) : (
          <span className="text-13 font-medium text-ink">Version {version?.version_no ?? 1}</span>
        )}
        <span className="min-w-0 truncate text-13 text-ink-muted">
          {version?.original_name} · {formatFileSize(version?.size)}
          {t?.word_count ? ` · ${formatCount(t.word_count)} words` : ''}
        </span>
        <span className="ml-auto flex items-center gap-1">
          <IconButton icon={WrapText} label={wrap ? 'Turn off line wrapping' : 'Wrap long lines'} size="sm" active={wrap} onClick={() => setWrap((w) => !w)} />
          <IconButton
            icon={Download}
            label="Download original"
            size="sm"
            disabled={!version}
            onClick={async () => {
              const res = await downloadVersion(version)
              if (!res.ok) toast.error(res.message)
            }}
          />
        </span>
      </div>
      <div tabIndex={0} aria-label="Document text" className="min-h-[360px] flex-1 overflow-auto overscroll-contain focus-visible:outline-offset-[-2px] max-lg:h-[60vh]">
        {text.isPending ? (
          <div className="p-5">
            <SkeletonText lines={14} />
          </div>
        ) : text.isError ? (
          <ErrorState compact description={errorMessage(text.error)} onRetry={text.refetch} retrying={text.isFetching} />
        ) : t.status === 'pending' ? (
          <EmptyState
            compact
            tone="neutral"
            icon={RefreshCw}
            title="Text is still being extracted"
            description="The background worker has not processed this file yet. You can grade from the original meanwhile."
            action={
              <Button size="sm" variant="secondary" icon={RefreshCw} loading={text.isFetching} onClick={() => text.refetch()}>
                Check again
              </Button>
            }
          />
        ) : t.status === 'failed' || t.status === 'empty' || !t.text ? (
          <EmptyState compact tone="neutral" icon={FileWarning} title={t.status === 'empty' ? 'Too little text' : 'No text could be read'} description={t.error ?? 'Download the original file to read it.'} />
        ) : (
          <pre className={cn('px-5 py-4 text-ink', mono ? 'font-mono text-13 leading-6' : 'font-body text-[15px] leading-7', wrap ? 'whitespace-pre-wrap break-words [overflow-wrap:anywhere]' : 'w-max min-w-full whitespace-pre')}>{t.text}</pre>
        )}
      </div>
    </section>
  )
}
