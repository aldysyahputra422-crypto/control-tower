import { describe, expect, it } from 'vitest'
import { PLATE_REGION_CODES, formatPlateInput, isValidPlate, normalizePlate, plateError } from '@/lib/domain/plate'

describe('plat nomor', () => {
  it('menormalkan saat mengetik: huruf besar, spasi tunggal di batas huruf/angka', () => {
    expect(normalizePlate('n1234ab')).toBe('N 1234 AB')
    expect(normalizePlate(' l  1234 xy ')).toBe('L 1234 XY')
    expect(normalizePlate('ag-6714-stq')).toBe('AG 6714 STQ')
    expect(normalizePlate('B1A')).toBe('B 1 A')
  })

  it('selama mengetik spasi di akhir dibiarkan', () => {
    expect(formatPlateInput('n ')).toBe('N ')
    expect(formatPlateInput('n1')).toBe('N 1')
    expect(formatPlateInput('  w 12')).toBe('W 12')
  })

  it('menerima plat sah, termasuk tanpa akhiran dan kode 2 huruf', () => {
    for (const p of ['N 1234 AB', 'L 9123 AB', 'W 1 A', 'B 1', 'AG 4286 TOO', 'DK 1234 ABC', 'KT 77 Z', 'BK 1 AA', 'n1234ab']) {
      expect(isValidPlate(p), p).toBe(true)
    }
  })

  it('menolak bentuk salah dengan pesan yang jelas', () => {
    expect(plateError('')).toBe('Isi plat nomor.')
    expect(plateError('1234 AB')).toMatch(/Tulis plat seperti/)
    expect(plateError('N 12345 AB')).toMatch(/Tulis plat seperti/)
    expect(plateError('N 1234 ABCD')).toMatch(/Tulis plat seperti/)
    expect(plateError('ABC 1 A')).toMatch(/Tulis plat seperti/)
    expect(plateError('N AB')).toMatch(/Tulis plat seperti/)
    expect(plateError('N 30 0')).toMatch(/Tulis plat seperti/)
    expect(plateError('N 0123 AB')).toMatch(/diawali 0/)
  })

  it('kode wilayah harus dari daftar resmi', () => {
    expect(plateError('X 1234 AB')).toMatch(/Kode wilayah X tidak dikenal/)
    expect(plateError('ZZ 1 A')).toMatch(/Kode wilayah ZZ/)
    expect(PLATE_REGION_CODES).toEqual(expect.arrayContaining(['B', 'L', 'N', 'W', 'AG', 'AE', 'DK', 'KT', 'BA', 'EA', 'KB', 'DR']))
    expect(new Set(PLATE_REGION_CODES).size).toBe(PLATE_REGION_CODES.length)
  })
})
