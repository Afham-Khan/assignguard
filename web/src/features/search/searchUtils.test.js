import { describe, expect, it } from 'vitest'
import { splitHighlight } from './searchUtils'

const marked = (runs) => runs.filter((r) => r.match).map((r) => r.text)

describe('splitHighlight', () => {
  it('marks a case-insensitive match and keeps the original casing', () => {
    expect(splitHighlight('Web Engineering', 'eng')).toEqual([
      { text: 'Web ', match: false },
      { text: 'Eng', match: true },
      { text: 'ineering', match: false },
    ])
  })

  it('marks every occurrence', () => {
    expect(marked(splitHighlight('Lab 1 · lab report', 'LAB'))).toEqual(['Lab', 'lab'])
  })

  it('matches at the very start and end', () => {
    expect(splitHighlight('SE-312', 'se-312')).toEqual([{ text: 'SE-312', match: true }])
  })

  it('treats regex characters literally and trims the query', () => {
    expect(marked(splitHighlight('100% (final) done', '  (final) '))).toEqual(['(final)'])
    expect(marked(splitHighlight('a.b', '.'))).toEqual(['.'])
  })

  it('returns plain text when there is no query or no match', () => {
    expect(splitHighlight('Grades', '')).toEqual([{ text: 'Grades', match: false }])
    expect(splitHighlight('Grades', 'xyz')).toEqual([{ text: 'Grades', match: false }])
    expect(splitHighlight('', 'a')).toEqual([])
    expect(splitHighlight(null, 'a')).toEqual([])
  })

  it('does not drift when lower-casing changes the length', () => {
    expect(splitHighlight('İstanbul', 'stan')).toEqual([{ text: 'İstanbul', match: false }])
  })
})
