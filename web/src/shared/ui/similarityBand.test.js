import { describe, expect, it } from 'vitest'
import { similarityBand } from './ScoreBadge'

// ARCHITECTURE §8: < 25 low · 25 – threshold watch · ≥ threshold high. A high score is a flag, not a verdict.
describe('similarityBand', () => {
  it('uses the boundaries exactly (25 is watch, the threshold itself is high)', () => {
    expect(similarityBand(24.9, 40).key).toBe('low')
    expect(similarityBand(25, 40).key).toBe('watch')
    expect(similarityBand(39.9, 40).key).toBe('watch')
    expect(similarityBand(40, 40)).toEqual({ key: 'high', label: 'High', tone: 'danger' })
  })

  it('respects a per-assignment threshold (e.g. Lab 5 at 35%)', () => {
    expect(similarityBand(36, 35).key).toBe('high')
    expect(similarityBand(36).key).toBe('watch')
  })

  it('accepts decimal strings from the API and shows "Not checked" when there is no score', () => {
    expect(similarityBand('72.30', 40).key).toBe('high')
    expect(similarityBand(null).key).toBe('none')
    expect(similarityBand('').key).toBe('none')
    expect(similarityBand(0).key).toBe('low')
  })
})
