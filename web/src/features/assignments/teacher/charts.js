/** Chart rows for the 10 percentage buckets the API returns ({ range: '0-9', count } or { from, to, count }). */
const short = (i) => (i === 9 ? '90+' : String(i * 10))
const long = (i) => (i === 9 ? '90–100%' : `${i * 10}–${i * 10 + 9}%`)

/** Score buckets: one tone (magnitude, not a judgement). */
export const scoreBuckets = (buckets = []) =>
  buckets.map((b, i) => ({ label: long(i), short: short(i), count: b.count ?? 0, tone: 'action' }))

/**
 * Similarity buckets coloured by the band of each bucket's midpoint: < 25 low (success),
 * 25 – threshold watch (warning), ≥ threshold high (danger). Matches ScoreBadge.
 */
export const similarityBuckets = (buckets = [], threshold = 40) =>
  buckets.map((b, i) => {
    const mid = (b.from ?? i * 10) + 5
    const tone = mid >= threshold ? 'danger' : mid >= 25 ? 'warning' : 'success'
    return { label: long(i), short: short(i), count: b.count ?? 0, tone, note: tone === 'danger' ? 'high band' : tone === 'warning' ? 'watch band' : 'low band' }
  })
