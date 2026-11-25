import { describe, expect, it } from 'vitest'
import { latePenalty } from './GradingPanel'

// Mirrors api/app/Services/GradingService::applyLatePenalty:
//   penalty = round(min(raw, raw × late_days × rate / 100), 2); final = round(raw − penalty, 2)
describe('latePenalty (grading preview matches GradingService)', () => {
  it('applies no penalty to on-time work', () => {
    expect(latePenalty(18, 0, 10)).toEqual({ penalty: 0, final: 18 })
  })

  it('deducts rate% of raw per day late', () => {
    expect(latePenalty(20, 1, 10)).toEqual({ penalty: 2, final: 18 })
    expect(latePenalty(20, 2, 10)).toEqual({ penalty: 4, final: 16 })
  })

  it('never takes more than the raw score (final cannot go negative)', () => {
    expect(latePenalty(20, 15, 10)).toEqual({ penalty: 20, final: 0 })
  })

  it('rounds penalty and final to 2 decimals like numeric(6,2)', () => {
    // 17.35 × 3 × 7.5 / 100 = 3.90375 → 3.9 ; 17.35 − 3.9 = 13.45
    expect(latePenalty(17.35, 3, 7.5)).toEqual({ penalty: 3.9, final: 13.45 })
    // 33.33 × 1 × 10 / 100 = 3.333 → 3.33 ; final 30
    expect(latePenalty(33.33, 1, 10)).toEqual({ penalty: 3.33, final: 30 })
  })

  it('treats a missing rate or late_days as no penalty and accepts the rate as a decimal string from the API', () => {
    expect(latePenalty(15, undefined, 10)).toEqual({ penalty: 0, final: 15 })
    expect(latePenalty(15, 2, null)).toEqual({ penalty: 0, final: 15 })
    expect(latePenalty(15, 2, '10.00')).toEqual({ penalty: 3, final: 12 })
  })

  it('shows nothing until a raw score is entered', () => {
    expect(latePenalty(null, 2, 10)).toEqual({ penalty: null, final: null })
    expect(latePenalty(NaN, 2, 10)).toEqual({ penalty: null, final: null })
  })
})
