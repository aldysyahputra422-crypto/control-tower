import { describe, expect, test } from 'vitest'
import { addDays, formatTanggal, todayWIB } from '@/lib/domain/dates'

describe('dates', () => {
  test('todayWIB memakai WIB, bukan UTC (Review Focus 1)', () => {
    expect(todayWIB(new Date('2026-12-01T17:30:00Z'))).toBe('2026-12-02')
    expect(todayWIB(new Date('2026-12-01T16:59:00Z'))).toBe('2026-12-01')
  })
  test('formatTanggal', () => {
    expect(formatTanggal('2026-12-02')).toBe('Rabu, 2 Des 2026')
    expect(formatTanggal('2026-11-27')).toBe('Jumat, 27 Nov 2026')
  })
  test('addDays melewati batas bulan dan tahun', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2026-11-27', 8)).toBe('2026-12-05')
  })
})
