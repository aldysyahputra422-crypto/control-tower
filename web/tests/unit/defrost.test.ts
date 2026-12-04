import { describe, expect, test } from 'vitest'
import { clashTimes, clashesUnloading, defrostMoves, minutesLabel, toMinutes, UNLOADING_WINDOWS } from '@/lib/domain/defrost'

const room = (times: string[], minutes = 25, zone: 'chilled' | 'frozen' = 'frozen') =>
  times.map((startTime) => ({ warehouseCode: 'KJY', zone, startTime, minutes }))

describe('defrost: jam bongkar', () => {
  test('jam bongkar diturunkan dari slot truk', () => {
    expect(UNLOADING_WINDOWS).toEqual([{ slot: 1, start: 480, end: 660 }, { slot: 2, start: 780, end: 960 }])
  })

  test('jam ↔ menit', () => {
    expect(toMinutes('09:30')).toBe(570)
    expect(toMinutes('09.30')).toBe(570)
    expect(minutesLabel(570)).toBe('09.30')
    expect(minutesLabel(0)).toBe('00.00')
  })

  test('bentrok bila jendela defrost menyentuh jam bongkar (batas tidak dihitung)', () => {
    expect(clashesUnloading(toMinutes('09:30'), 25)).toBe(true)
    expect(clashesUnloading(toMinutes('07:40'), 25)).toBe(true) // 07.40–08.05
    expect(clashesUnloading(toMinutes('07:35'), 25)).toBe(false) // selesai tepat 08.00
    expect(clashesUnloading(toMinutes('11:00'), 25)).toBe(false)
    expect(clashesUnloading(toMinutes('15:50'), 20)).toBe(true)
    expect(clashesUnloading(toMinutes('16:00'), 20)).toBe(false)
  })

  test('clashTimes: hanya jam yang bentrok, urut', () => {
    expect(clashTimes(room(['14:00', '03:30', '21:00', '09:30']))).toEqual(['09.30', '14.00'])
    expect(clashTimes(room(['00:00', '06:00', '11:30', '18:00']))).toEqual([])
  })
})

describe('defrost: jam pengganti', () => {
  test('Kejayan frozen: 09.30 → 11.30, 14.00 → 16.30 (12.00 terlalu dekat dengan 11.30)', () => {
    const moves = defrostMoves(room(['03:30', '09:30', '14:00', '21:00']), room(['05:00', '17:00'], 20, 'chilled'))
    expect(moves).toEqual([{ from: '09.30', to: '11.30' }, { from: '14.00', to: '16.30' }])
  })

  test('tanpa bentrokan: tidak ada yang digeser', () => {
    expect(defrostMoves(room(['00:00', '06:00', '11:30', '18:00']))).toEqual([])
  })

  test('satu bentrokan: jam terdekat di luar jam bongkar + jeda 30 menit', () => {
    // 10.00: sesudah 11.30 (90 mnt) vs sebelum 07.00 (180 mnt)
    expect(defrostMoves(room(['10:00']))).toEqual([{ from: '10.00', to: '11.30' }])
    // 08.30: 07.00 (90 mnt) lebih dekat daripada 11.30 (180 mnt)
    expect(defrostMoves(room(['08:30']))).toEqual([{ from: '08.30', to: '07.00' }])
  })

  test('tidak menumpuk dengan defrost ruang lain di gudang yang sama', () => {
    // 11.30 dipakai ruang chilled → 12.00 (tetap ≥ 30 mnt sebelum 13.00)
    const moves = defrostMoves(room(['10:00']), room(['11:30'], 20, 'chilled'))
    expect(moves).toEqual([{ from: '10.00', to: '12.00' }])
  })

  test('jarak ≥ 3 jam dari defrost lain di ruang yang sama, termasuk pengganti yang sudah dipilih', () => {
    // 09.30 → 11.30; 14.00 tidak boleh ke 12.00 (30 mnt dari 11.30) → 16.30
    expect(defrostMoves(room(['09:30', '14:00']))).toEqual([{ from: '09.30', to: '11.30' }, { from: '14.00', to: '16.30' }])
    // 06.30 tetap: 10.00 tidak boleh ke 07.00 (dekat) → 11.30
    expect(defrostMoves(room(['06:30', '10:00']))).toEqual([{ from: '10.00', to: '11.30' }])
  })
})
