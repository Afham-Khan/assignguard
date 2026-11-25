import { describe, expect, it } from 'vitest'
import { formatBody, receiptBody, toReceiptCode } from './useReceipt'

describe('receipt code input (public /verify page)', () => {
  it('normalises whatever a student types or pastes to the canonical AG-XXXX-XXXX code', () => {
    for (const raw of ['AG-PSAG-W3A7', 'ag-psag w3a7', 'psagw3a7', ' AG PSAG-W3A7 ', 'agpsagw3a7']) {
      expect(toReceiptCode(receiptBody(raw))).toBe('AG-PSAG-W3A7')
    }
  })

  it('does not strip a leading "AG" that is part of the 8-character body', () => {
    expect(receiptBody('AGXYW3A7')).toBe('AGXYW3A7')
  })

  it('caps the body at 8 characters and drops symbols', () => {
    expect(receiptBody('AG-PSAG-W3A7-EXTRA')).toBe('PSAGW3A7')
    expect(receiptBody('<script>')).toBe('SCRIPT')
    expect(receiptBody()).toBe('')
  })

  it('formats partial input progressively while typing', () => {
    expect(formatBody('PSA')).toBe('PSA')
    expect(formatBody('PSAG')).toBe('PSAG')
    expect(formatBody('PSAGW')).toBe('PSAG-W')
  })
})
