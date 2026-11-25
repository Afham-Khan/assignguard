/**
 * Split a document into plain and highlighted runs by passage boundaries (not per character), so a
 * 100k-character text becomes at most ~2 × passages + 1 spans.
 * Passage offsets are Unicode code points with an exclusive end (backend SimilarityEngine), so the text is
 * indexed through Array.from (surrogate pairs count as one), never with String#slice.
 *
 *   buildSegments(text, passages.map((p) => p.a)) → [{ text, passage: null | index, first: bool }]
 */
export function buildSegments(text, ranges) {
  const cps = Array.from(text ?? '')
  const n = cps.length
  const spans = ranges
    .map((r, index) => (Array.isArray(r) ? { start: Math.max(0, Math.min(n, r[0])), end: Math.max(0, Math.min(n, r[1])), index } : null))
    .filter((r) => r && r.end > r.start)

  const cuts = new Set([0, n])
  spans.forEach((s) => {
    cuts.add(s.start)
    cuts.add(s.end)
  })
  const points = [...cuts].sort((a, b) => a - b)
  const seen = new Set()
  const out = []
  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i]
    const to = points[i + 1]
    if (to <= from) continue
    let hit = null
    for (const s of spans) if (s.start <= from && s.end >= to && (hit === null || s.index < hit)) hit = s.index
    const piece = cps.slice(from, to).join('')
    const prev = out[out.length - 1]
    if (prev && prev.passage === hit) {
      prev.text += piece
      prev.length += to - from
      continue
    }
    const first = hit !== null && !seen.has(hit)
    if (hit !== null) seen.add(hit)
    out.push({ text: piece, passage: hit, first, length: to - from })
  }
  return { segments: out, length: n }
}

/** Highlight colour per passage index, the same on both sides. */
export const HIGHLIGHT = ['bg-highlight-1', 'bg-highlight-2', 'bg-highlight-3', 'bg-highlight-4']
export const highlightFor = (index) => HIGHLIGHT[index % HIGHLIGHT.length]
