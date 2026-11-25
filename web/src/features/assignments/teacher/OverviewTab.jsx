import { CheckCircle2, ClipboardCheck, Clock, FileText, Gauge, ListChecks, ShieldAlert, Users } from 'lucide-react'
import { Link } from 'react-router'
import { formatPercent, formatScore } from '@/core/format'
import { errorMessage } from '@/core/query'
import { cn } from '@/shared/lib/cn'
import { Reveal } from '@/shared/motion'
import { Badge, Button, Card, CardBody, CardHeader, EmptyState, ErrorState, FigureStrip, KeyValueList, Markdown, Skeleton } from '@/shared/ui'
import { DistributionChart } from './LazyDistributionChart'
import { latePolicyText } from '../assignmentStatus'
import { scoreBuckets, similarityBuckets } from './charts'

export function BandLegend({ threshold, className }) {
  const items = [
    { tone: 'bg-success', label: 'Low < 25%' },
    { tone: 'bg-warning', label: threshold > 25 ? `Watch 25–${threshold - 1}%` : 'Watch —' },
    { tone: 'bg-danger', label: `High ≥ ${threshold}%` },
  ]
  return (
    <ul className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted', className)} aria-label="Similarity bands">
      {items.map((i) => (
        <li key={i.label} className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className={cn('size-2.5 rounded-sm', i.tone)} />
          {i.label}
        </li>
      ))}
    </ul>
  )
}

function ChartCard({ title, description, children, loading, empty, footer }) {
  return (
    <Card className="flex flex-col">
      <CardHeader title={title} description={description} />
      <CardBody className="flex-1">
        {loading ? <Skeleton className="h-[200px] w-full" /> : empty ?? children}
      </CardBody>
      {footer ? <div className="border-t border-line px-5 py-3">{footer}</div> : null}
    </Card>
  )
}

const pctOf = (n, d) => (d > 0 ? Math.round((n / d) * 100) : 0)

/** Teacher overview: headline figures from /stats, both distributions, then the brief and the rubric. */
export function OverviewTab({ assignment: a, stats }) {
  const s = stats.data
  const loading = stats.isPending
  const threshold = a.similarity_threshold ?? 40
  const max = Number(s?.max_points ?? a.max_points) || 0
  const avgPct = s?.average_final !== null && s?.average_final !== undefined && max > 0 ? (s.average_final / max) * 100 : null

  if (stats.isError && !s) {
    return (
      <Card>
        <ErrorState description={errorMessage(stats.error)} onRetry={stats.refetch} retrying={stats.isFetching} />
      </Card>
    )
  }

  const graded = s?.graded ?? 0
  const scoreRows = scoreBuckets(s?.score_distribution)
  const simRows = similarityBuckets(s?.similarity_distribution, threshold)
  const rubric = a.rubric ?? []

  return (
    <div className="space-y-6">
      <FigureStrip
        loading={loading}
        variant="strip"
        items={[
          { label: 'Submitted', value: s?.submitted ?? 0, unit: `/ ${s?.enrolled ?? 0}`, icon: Users, hint: `${pctOf(s?.submitted ?? 0, s?.enrolled ?? 0)}% of enrolled students` },
          {
            label: 'On time',
            value: s?.on_time ?? 0,
            icon: Clock,
            tone: 'info',
            hint: `${s?.late ?? 0} late · ${s?.missing ?? 0} missing${s?.not_required ? ` · ${s.not_required} not required` : ''}`,
          },
          { label: 'Graded', value: graded, icon: ClipboardCheck, tone: 'action', hint: `${s?.released ?? 0} released to students` },
          {
            label: 'Average score',
            value: s?.average_final ?? '—',
            decimals: 1,
            unit: max ? `/ ${formatScore(max)}` : undefined,
            icon: Gauge,
            tone: 'success',
            hint: avgPct !== null ? `${formatPercent(avgPct)} across ${graded} graded` : 'No grades yet',
          },
          {
            label: 'Flagged',
            value: s?.flagged ?? 0,
            icon: ShieldAlert,
            tone: 'danger',
            emphasis: (s?.flagged ?? 0) > 0,
            hint: s?.average_similarity !== null && s?.average_similarity !== undefined ? `Average similarity ${formatPercent(s.average_similarity)}` : `Threshold ${threshold}%`,
            to: `/assignments/${a.id}/similarity`,
          },
        ]}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard
          title="Score distribution"
          description="Final scores as a percentage of max points"
          loading={loading}
          empty={
            graded === 0 ? (
              <EmptyState
                compact
                tone="neutral"
                icon={ClipboardCheck}
                title="No grades yet"
                description="The distribution appears once you grade submissions."
                action={
                  <Button asChild size="sm" variant="secondary">
                    <Link to={`/assignments/${a.id}/submissions?status=submitted`}>Start grading</Link>
                  </Button>
                }
              />
            ) : undefined
          }
        >
          <DistributionChart label="Score distribution" xLabel="Final score (%)" data={scoreRows} />
        </ChartCard>
        <ChartCard
          title="Similarity distribution"
          description="Each submission's highest match"
          loading={loading}
          footer={<BandLegend threshold={threshold} />}
          empty={
            !a.similarity_enabled ? (
              <EmptyState compact tone="neutral" icon={ShieldAlert} title="Similarity checks are off" description="Turn them on in the assignment's Integrity settings to compare submissions." />
            ) : simRows.every((r) => r.count === 0) ? (
              <EmptyState compact tone="neutral" icon={ShieldAlert} title="Nothing checked yet" description="Scores appear here as soon as submissions have been compared." />
            ) : undefined
          }
        >
          <DistributionChart label="Similarity distribution" xLabel="Highest similarity (%)" data={simRows} unit={{ one: 'submission', many: 'submissions' }} yLabel="Submissions" />
        </ChartCard>
      </div>

      <Reveal className="grid gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card>
          <CardHeader title="Brief" icon={FileText} />
          <CardBody>
            {a.instructions ? (
              <div className="max-h-[420px] overflow-y-auto pr-1">
                <Markdown source={a.instructions} />
              </div>
            ) : (
              <p className="text-sm text-ink-subtle">No instructions written yet.</p>
            )}
            <KeyValueList
              className="mt-5 border-t border-line pt-4"
              items={[
                { label: 'Late policy', value: latePolicyText(a) },
                { label: 'File types', value: (a.allowed_extensions ?? []).map((e) => `.${e}`).join(', ') || '—' },
                { label: 'Limits', value: `${a.max_file_mb} MB per file · ${a.max_attempts} ${a.max_attempts === 1 ? 'attempt' : 'attempts'}` },
                {
                  label: 'Similarity',
                  value: a.similarity_enabled ? `On · flag at ${threshold}%${a.show_similarity_to_students ? ' · students see their score' : ''}` : 'Off',
                },
              ]}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader
            title="Rubric"
            icon={ListChecks}
            description={rubric.length ? `${rubric.length} criteria · ${formatScore(a.max_points)} points` : `No rubric · ${formatScore(a.max_points)} points, graded as one score`}
            actions={a.rubric_locked ? <Badge tone="neutral">Locked</Badge> : null}
          />
          {rubric.length ? (
            <ol className="divide-y divide-line">
              {rubric.map((c, i) => (
                <li key={c.id} className="flex items-start gap-3 px-5 py-3">
                  <span className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded bg-surface-hover text-2xs font-semibold tabular-nums text-ink-muted">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-ink">{c.title}</span>
                    {c.description ? <span className="mt-0.5 block text-13 text-ink-muted">{c.description}</span> : null}
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-ink">{formatScore(c.max_points)}</span>
                </li>
              ))}
            </ol>
          ) : (
            <EmptyState
              compact
              tone="neutral"
              icon={CheckCircle2}
              title="No rubric"
              description="Criteria make grading consistent and let AI draft feedback per criterion."
              action={
                !a.rubric_locked ? (
                  <Button asChild size="sm" variant="secondary">
                    <Link to={`/assignments/${a.id}/edit#rubric`}>Add a rubric</Link>
                  </Button>
                ) : undefined
              }
            />
          )}
        </Card>
      </Reveal>
    </div>
  )
}
