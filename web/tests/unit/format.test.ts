import { describe, expect, it } from 'vitest'
import { formatHours, formatPct, formatRupiah, rupiahParts, formatDateShort } from '@/lib/format'

describe('formatRupiah', () => {
  it('juta dengan satu desimal koma', () => {
    expect(formatRupiah(412_800_000)).toBe('Rp 412,8 jt')
    expect(formatRupiah(1_500_000)).toBe('Rp 1,5 jt')
    expect(formatRupiah(18_449_999)).toBe('Rp 18,4 jt')
  })
  it('juta bulat tanpa ,0', () => {
    expect(formatRupiah(3_000_000)).toBe('Rp 3 jt')
    expect(formatRupiah(2_970_000)).toBe('Rp 3 jt')
  })
  it('miliar memakai M, termasuk pembulatan dari 999,96 jt', () => {
    expect(formatRupiah(1_240_000_000)).toBe('Rp 1,2 M')
    expect(formatRupiah(999_960_000)).toBe('Rp 1 M')
  })
  it('di bawah 1 juta ditulis lengkap dengan titik ribuan', () => {
    expect(formatRupiah(750_000)).toBe('Rp 750.000')
    expect(formatRupiah(0)).toBe('Rp 0')
    expect(formatRupiah(999_499)).toBe('Rp 999.499')
  })
  it('negatif memakai tanda minus', () => {
    expect(formatRupiah(-1_500_000)).toBe('−Rp 1,5 jt')
  })
  it('rupiahParts memecah awalan, angka, satuan', () => {
    expect(rupiahParts(412_800_000)).toEqual({ sign: '', prefix: 'Rp', value: '412,8', unit: 'jt' })
    expect(rupiahParts(750_000)).toEqual({ sign: '', prefix: 'Rp', value: '750.000', unit: '' })
  })
})

describe('format lain', () => {
  it('persen satu desimal koma', () => {
    expect(formatPct(0.9734)).toBe('97,3%')
    expect(formatPct(0.02)).toBe('2%')
    expect(formatPct(0.38, { signed: true })).toBe('+38%')
    expect(formatPct(-0.051, { signed: true })).toBe('−5,1%')
    expect(formatPct(1.084, { signed: true, digits: 0 })).toBe('+108%')
    expect(formatPct(-0.063, { signed: true, digits: 0 })).toBe('−6%')
  })
  it('jam satu desimal koma', () => {
    expect(formatHours(3.14)).toBe('3,1 jam')
    expect(formatHours(2)).toBe('2 jam')
  })
  it('tanggal pendek', () => {
    expect(formatDateShort('2026-11-27')).toBe('27 Nov')
    expect(formatDateShort('2026-10-29')).toBe('29 Okt')
  })
})
