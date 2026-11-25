/** Spring / Summer / Fall for last year → next year (+ any term already in use). */
export function termOptions(extra = []) {
  const y = new Date().getFullYear()
  const out = []
  ;[y - 1, y, y + 1].forEach((year) => ['Spring', 'Summer', 'Fall'].forEach((s) => out.push(`${s} ${year}`)))
  extra.filter(Boolean).forEach((t) => !out.includes(t) && out.push(t))
  return out.map((t) => ({ value: t, label: t }))
}

export const currentTerm = () => {
  const d = new Date()
  const m = d.getMonth()
  return `${m <= 4 ? 'Spring' : m <= 6 ? 'Summer' : 'Fall'} ${d.getFullYear()}`
}
