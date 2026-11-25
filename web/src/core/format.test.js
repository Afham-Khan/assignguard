import { describe, expect, it } from 'vitest'
import { dueLabel, formatDate, formatFileSize, formatPercent, formatScore, initials, toDate } from './format'

// Local-time ISO strings (no Z) keep these tests independent of the machine's time zone.
const NOW = new Date(2026, 10, 24, 12, 0, 0)
const H = 3_600_000
const at = (ms) => new Date(NOW.getTime() + ms).toISOString()

describe('toDate / formatDate (Safari-safe ISO parsing)', () => {
  it('parses ISO strings and rejects non-ISO or empty input instead of showing "Invalid Date"', () => {
    expect(formatDate('2026-11-24T14:05:00')).toBe('24 Nov 2026')
    expect(toDate('24/11/2026')).toBeNull()
    expect(toDate('')).toBeNull()
    expect(toDate(12345)).toBeNull()
    expect(formatDate(null)).toBe('—')
  })
})

describe('dueLabel (deadline phrasing + tone)', () => {
  it('reads days ahead as neutral', () => {
    expect(dueLabel(at(7 * 24 * H), NOW)).toEqual({ text: 'Due in 7 days', tone: 'neutral' })
  })

  it('escalates tone as the deadline approaches', () => {
    expect(dueLabel(at(48 * H), NOW)).toEqual({ text: 'Due in 2 days', tone: 'info' })
    expect(dueLabel(at(5 * H), NOW)).toEqual({ text: 'Due in 5 h', tone: 'warning' })
    expect(dueLabel(at(20 * 60_000), NOW)).toEqual({ text: 'Due in 20 min', tone: 'warning' })
  })

  it('says "Due now" in the last minute and "Overdue by" after the deadline', () => {
    expect(dueLabel(at(30_000), NOW)).toEqual({ text: 'Due now', tone: 'danger' })
    expect(dueLabel(at(-2 * H), NOW)).toEqual({ text: 'Overdue by 2 h', tone: 'danger' })
    expect(dueLabel(at(-24 * 3 * H), NOW)).toEqual({ text: 'Overdue by 3 days', tone: 'danger' })
  })

  it('uses singular "day" and handles a missing due date', () => {
    expect(dueLabel(at(24 * H + 12 * H), NOW).text).toBe('Due in 36 h')
    expect(dueLabel(at(60 * H), NOW).text).toBe('Due in 3 days')
    expect(dueLabel(null, NOW)).toEqual({ text: 'No due date', tone: 'neutral' })
  })
})

describe('formatFileSize', () => {
  it('formats bytes in human units', () => {
    expect(formatFileSize(0)).toBe('0 B')
    expect(formatFileSize(1023)).toBe('1023 B')
    expect(formatFileSize(1536)).toBe('1.5 KB')
    expect(formatFileSize(1024)).toBe('1 KB')
    expect(formatFileSize(10 * 1024 * 1024)).toBe('10 MB')
    expect(formatFileSize(150 * 1024 * 1024)).toBe('150 MB')
  })

  it('shows a dash for invalid sizes', () => {
    expect(formatFileSize(-1)).toBe('—')
    expect(formatFileSize('abc')).toBe('—')
  })
})

describe('formatPercent / formatScore', () => {
  it('rounds percentages to one place and trims a trailing .0', () => {
    expect(formatPercent(42.456)).toBe('42.5%')
    expect(formatPercent(40)).toBe('40%')
    expect(formatPercent('87.50')).toBe('87.5%')
    expect(formatPercent(null)).toBe('—')
  })

  it('formats API decimal scores with optional max', () => {
    expect(formatScore('18.50', '20.00')).toBe('18.5 / 20')
    expect(formatScore(0)).toBe('0')
    expect(formatScore(null, 20)).toBe('—')
    expect(formatScore('n/a')).toBe('—')
  })
})

describe('initials', () => {
  it('skips titles and uses first + last word', () => {
    expect(initials('Dr. Sana Malik')).toBe('SM')
    expect(initials('Maryam Nawaz Butt')).toBe('MB')
    expect(initials('admin')).toBe('A')
    expect(initials('   ')).toBe('?')
  })
})
