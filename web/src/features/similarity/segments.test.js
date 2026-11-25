import { describe, expect, it } from 'vitest'
import { buildSegments, highlightFor } from './segments'

const texts = (segments) => segments.map((s) => s.text)

describe('buildSegments (compare-view highlighting)', () => {
  it('returns one plain run when there are no passages', () => {
    const { segments, length } = buildSegments('hello world', [])
    expect(segments).toEqual([{ text: 'hello world', passage: null, first: false, length: 11 }])
    expect(length).toBe(11)
  })

  it('splits text into plain / highlighted / plain around one passage (end exclusive)', () => {
    const { segments } = buildSegments('abcdefghij', [[2, 5]])
    expect(texts(segments)).toEqual(['ab', 'cde', 'fghij'])
    expect(segments.map((s) => s.passage)).toEqual([null, 0, null])
    expect(segments[1].first).toBe(true)
  })

  it('reassembles the original text exactly (nothing lost or duplicated)', () => {
    const text = 'The quick brown fox jumps over the lazy dog.'
    const { segments } = buildSegments(text, [[4, 9], [10, 19], [35, 44]])
    expect(texts(segments).join('')).toBe(text)
    expect(segments.reduce((n, s) => n + s.length, 0)).toBe(text.length)
  })

  it('counts offsets in Unicode code points, not UTF-16 units (emoji/astral chars)', () => {
    // '😀' is one code point but two UTF-16 units; the backend sends code-point offsets.
    const text = '😀😀abc😀def'
    const { segments, length } = buildSegments(text, [[2, 5]])
    expect(length).toBe(9)
    expect(texts(segments)).toEqual(['😀😀', 'abc', '😀def'])
    // String#slice(2, 5) would have produced '😀a', which is the bug this guards against.
    expect('😀😀abc'.slice(2, 5)).not.toBe('abc')
  })

  it('handles accented / Urdu text without shifting highlights', () => {
    const text = 'café — نقل شدہ متن'
    const { segments } = buildSegments(text, [[7, 10]])
    expect(segments.find((s) => s.passage === 0).text).toBe('نقل')
  })

  it('gives overlapping ranges to the lower passage index (stable colour)', () => {
    const { segments } = buildSegments('0123456789', [[2, 6], [4, 8]])
    expect(segments.map((s) => [s.text, s.passage])).toEqual([
      ['01', null],
      ['2345', 0],
      ['67', 1],
      ['89', null],
    ])
  })

  it('keeps adjacent passages as separate runs and marks only the first run of each passage', () => {
    const { segments } = buildSegments('aaabbbccc', [[0, 3], [3, 6]])
    expect(segments.map((s) => [s.text, s.passage, s.first])).toEqual([
      ['aaa', 0, true],
      ['bbb', 1, true],
      ['ccc', null, false],
    ])
  })

  it('produces runs in document order even when passages arrive unsorted', () => {
    const { segments } = buildSegments('abcdefghij', [[7, 9], [1, 3]])
    expect(segments.map((s) => s.passage)).toEqual([null, 1, null, 0, null])
    expect(texts(segments)).toEqual(['a', 'bc', 'defg', 'hi', 'j'])
  })

  it('clamps out-of-range offsets and ignores empty, inverted or malformed ranges', () => {
    const { segments } = buildSegments('abcdef', [[-5, 2], [4, 99], [3, 3], [5, 4], null, 'x'])
    expect(texts(segments)).toEqual(['ab', 'cd', 'ef'])
    expect(segments.map((s) => s.passage)).toEqual([0, null, 1])
  })

  it('tolerates a missing text (document still loading)', () => {
    expect(buildSegments(null, [[0, 4]])).toEqual({ segments: [], length: 0 })
  })

  it('stays compact for a large document (spans scale with passages, not characters)', () => {
    const text = 'x'.repeat(100_000)
    const ranges = Array.from({ length: 50 }, (_, i) => [i * 1000, i * 1000 + 500])
    const { segments } = buildSegments(text, ranges)
    expect(segments.length).toBeLessThanOrEqual(2 * ranges.length + 1)
  })
})

describe('highlightFor', () => {
  it('cycles the four highlight tokens so both sides share a colour per passage', () => {
    expect([0, 1, 2, 3, 4, 9].map(highlightFor)).toEqual([
      'bg-highlight-1',
      'bg-highlight-2',
      'bg-highlight-3',
      'bg-highlight-4',
      'bg-highlight-1',
      'bg-highlight-2',
    ])
  })
})
