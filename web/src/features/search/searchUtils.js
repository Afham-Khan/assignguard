/**
 * Split `text` into runs so every case-insensitive occurrence of `query` can be marked.
 *   splitHighlight('Web Engineering', 'eng') → [{ text: 'Web ', match: false }, { text: 'Eng', match: true }, { text: 'ineering', match: false }]
 * Falls back to one plain run when lower-casing changes the length (some Unicode), so offsets never drift.
 */
export function splitHighlight(text, query) {
  const source = text == null ? '' : String(text)
  const needle = (query ?? '').trim().toLowerCase()
  if (!source || !needle) return source ? [{ text: source, match: false }] : []
  const haystack = source.toLowerCase()
  if (haystack.length !== source.length) return [{ text: source, match: false }]

  const runs = []
  let from = 0
  let hit = haystack.indexOf(needle)
  while (hit !== -1) {
    if (hit > from) runs.push({ text: source.slice(from, hit), match: false })
    runs.push({ text: source.slice(hit, hit + needle.length), match: true })
    from = hit + needle.length
    hit = haystack.indexOf(needle, from)
  }
  if (from < source.length) runs.push({ text: source.slice(from), match: false })
  return runs
}

const RECENT_MAX = 5
const recentKey = (userId) => `assignguard.search.recent.${userId ?? 'anon'}`

/** Recently opened results ({ group, title, subtitle, url }), newest first. Storage can be missing or blocked. */
export function readRecent(userId) {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(recentKey(userId)) || '[]')
    return Array.isArray(parsed) ? parsed.filter((r) => r && typeof r.url === 'string' && typeof r.title === 'string').slice(0, RECENT_MAX) : []
  } catch {
    return []
  }
}

export function pushRecent(userId, entry) {
  const next = [entry, ...readRecent(userId).filter((r) => r.url !== entry.url)].slice(0, RECENT_MAX)
  try {
    window.localStorage.setItem(recentKey(userId), JSON.stringify(next))
  } catch {
    /* private mode or quota: recents are a convenience */
  }
  return next
}

export const isMacLike = () => {
  if (typeof navigator === 'undefined') return false
  return /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent || '')
}

/** True when a key press should be left to a text field (typing "/" in an input must not open search). */
export const isTypingTarget = (el) => {
  if (!el || !(el instanceof Element)) return false
  if (el.isContentEditable) return true
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}
