// Deterministic mock data for the /dev/ui showcase (no API needed).
const FIRST = ['Ayesha', 'Bilal', 'Fatima', 'Hamza', 'Zainab', 'Usman', 'Maryam', 'Ali', 'Hira', 'Saad', 'Noor', 'Omar', 'Sana', 'Danish', 'Iqra']
const LAST = ['Khan', 'Ahmed', 'Malik', 'Raza', 'Siddiqui', 'Qureshi', 'Iqbal', 'Hussain', 'Shah', 'Javed']
const STATUSES = ['submitted', 'submitted', 'graded', 'returned', 'late']

let seed = 7
const rand = () => {
  seed = (seed * 16807) % 2147483647
  return (seed - 1) / 2147483646
}

const base = Date.UTC(2026, 10, 24, 18, 0, 0)

export const MOCK_SUBMISSIONS = Array.from({ length: 60 }, (_, i) => {
  const name = `${FIRST[Math.floor(rand() * FIRST.length)]} ${LAST[Math.floor(rand() * LAST.length)]}`
  const status = STATUSES[Math.floor(rand() * STATUSES.length)]
  const score = Math.round(rand() * rand() * 900) / 10
  const graded = status === 'graded' || status === 'returned'
  return {
    id: i + 1,
    student: name,
    student_no: `FA23-BSE-${String(101 + i).padStart(3, '0')}`,
    status,
    similarity_score: score,
    flagged: score >= 40,
    attempts: 1 + Math.floor(rand() * 3),
    last_submitted_at: new Date(base - Math.floor(rand() * 9 * 24 * 3_600_000)).toISOString(),
    final_score: graded ? Math.round((8 + rand() * 12) * 2) / 2 : null,
    size: Math.floor(40_000 + rand() * 2_400_000),
  }
})

/** Fake server: filter, sort and page like the API would (ARCHITECTURE §3 list params). */
export function fakeServerList(params) {
  const { page = 1, per_page = 25, search, sort, direction, status = [], flagged = [] } = params
  let rows = MOCK_SUBMISSIONS
  if (search) {
    const q = search.toLowerCase()
    rows = rows.filter((r) => r.student.toLowerCase().includes(q) || r.student_no.toLowerCase().includes(q))
  }
  if (status.length) rows = rows.filter((r) => status.includes(r.status))
  if (flagged.length) rows = rows.filter((r) => (flagged.includes('yes') ? r.flagged : !r.flagged))
  if (sort) {
    const dir = direction === 'desc' ? -1 : 1
    rows = [...rows].sort((a, b) => (a[sort] > b[sort] ? dir : a[sort] < b[sort] ? -dir : 0))
  }
  const total = rows.length
  const start = (page - 1) * per_page
  return new Promise((resolve) =>
    setTimeout(() => resolve({ data: rows.slice(start, start + per_page), meta: { current_page: page, per_page, total, last_page: Math.max(1, Math.ceil(total / per_page)) } }), 450),
  )
}

export const SAMPLE_MARKDOWN = `## Essay 2 — Requirements engineering

Write **1,200–1,500 words** comparing two elicitation techniques. Use *at least three* sources.

- Submit as \`.pdf\` or \`.docx\`
- Cite with IEEE style
- Include a short reflection

1. Introduction
2. Comparison
3. Conclusion

> The question text is excluded from similarity checks.

See the [rubric guide](https://example.edu/rubrics) before you start.

\`\`\`
receipt: AG-7Q2F-KD9M
sha256: 3f9a…c21e
\`\`\`
`
