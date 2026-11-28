import { describe, expect, it } from 'vitest'
import { formatDecimal, formatDecimal1, formatDelay, formatHours, formatPct, formatPoints, formatRupiah, rupiahParts, formatDateShort } from '@/lib/format'

describe('formatRupiah', () => {
  it('juta dengan satu desimal koma', () => {
    expect(formatRupiah(412_800_000)).toBe('Rp 412,8 jt')
    expect(formatRupiah(1_500_000)).toBe('Rp 1,5 jt')
    expect(formatRupiah(18_449_999)).toBe('Rp 18,4 jt')
  })
  it('juta selalu satu desimal (satu format Rupiah, juga untuk angka bulat)', () => {
    expect(formatRupiah(3_000_000)).toBe('Rp 3,0 jt')
    expect(formatRupiah(2_970_000)).toBe('Rp 3,0 jt')
    expect(formatRupiah(296_000_000)).toBe('Rp 296,0 jt')
  })
  it('miliar memakai M dengan dua desimal, termasuk pembulatan dari 999,96 jt', () => {
    expect(formatRupiah(1_240_000_000)).toBe('Rp 1,24 M')
    expect(formatRupiah(1_200_000_000)).toBe('Rp 1,20 M')
    expect(formatRupiah(3_804_400_000)).toBe('Rp 3,80 M')
    expect(formatRupiah(999_960_000)).toBe('Rp 1,00 M')
    expect(formatRupiah(999_940_000)).toBe('Rp 999,9 jt')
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
    expect(rupiahParts(1_204_000_000)).toEqual({ sign: '', prefix: 'Rp', value: '1,20', unit: 'M' })
  })
})

describe('format lain', () => {
  it('persen selalu satu desimal koma (satu format %)', () => {
    expect(formatPct(0.9734)).toBe('97,3%')
    expect(formatPct(0.02)).toBe('2,0%')
    expect(formatPct(0.01)).toBe('1,0%')
    expect(formatPct(0.38, { signed: true })).toBe('+38,0%')
    expect(formatPct(-0.051, { signed: true })).toBe('−5,1%')
    expect(formatPct(1.084, { signed: true })).toBe('+108,4%')
    expect(formatPct(0, { signed: true })).toBe('0,0%')
  })
  it('selisih poin satu desimal', () => {
    expect(formatPoints(0.004)).toBe('+0,4 poin')
    expect(formatPoints(-0.01)).toBe('−1,0 poin')
    expect(formatPoints(0)).toBe('0,0 poin')
  })
  it('jam satu desimal koma', () => {
    expect(formatHours(3.14)).toBe('3,1 jam')
    expect(formatHours(2)).toBe('2,0 jam')
  })
  it('formatDecimal1 selalu 1 desimal (tabel/grafik); formatDecimal tanpa ,0', () => {
    expect(formatDecimal1(2)).toBe('2,0')
    expect(formatDecimal1(3.14)).toBe('3,1')
    expect(formatDecimal1(5.96)).toBe('6,0')
    expect(formatDecimal(2)).toBe('2')
  })
  it('tanggal pendek', () => {
    expect(formatDateShort('2026-11-27')).toBe('27 Nov')
    expect(formatDateShort('2026-10-29')).toBe('29 Okt')
  })
})

describe('formatDelay: selisih vs target dalam kata', () => {
  it('lambat / cepat / sesuai', () => {
    expect(formatDelay(1.084)).toBe('108,4% lebih lambat')
    expect(formatDelay(-0.072)).toBe('7,2% lebih cepat')
    expect(formatDelay(0.0001)).toBe('sesuai target')
  })
})
