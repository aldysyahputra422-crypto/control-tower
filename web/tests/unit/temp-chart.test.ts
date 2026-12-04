import { describe, expect, test } from 'vitest'
import { chartSummary, clashNote, clockWIB, excursionMinutes, linePaths, roomHeadline, sixHourTicks, zoneDomain } from '@/lib/temp-chart'

describe('grafik suhu 24 jam', () => {
  test('tick tiap 6 jam WIB di dalam rentang', () => {
    const to = Date.parse('2026-12-03T12:00:00+07:00')
    expect(sixHourTicks(to - 86_400_000, to).map((t) => t.label)).toEqual(['18.00', '00.00', '06.00', '12.00'])
    const to2 = Date.parse('2026-12-03T21:41:00+07:00')
    expect(sixHourTicks(to2 - 86_400_000, to2).map((t) => t.label)).toEqual(['00.00', '06.00', '12.00', '18.00'])
  })

  test('sumbu Y bawaan, dilebarkan bila perlu', () => {
    expect(zoneDomain('chilled', [3, 8.5])).toEqual([0, 10])
    expect(zoneDomain('frozen', [-22, -12.4])).toEqual([-24, -12])
  })

  test('menit di luar target dan catatan bentrok', () => {
    expect(excursionMinutes('frozen', [{ c: -20 }, { c: -17.9 }, { c: -15 }])).toBe(20)
    expect(excursionMinutes('chilled', [{ c: 1.9 }, { c: 5 }, { c: 8.1 }])).toBe(20)
    expect(clashNote([])).toBeNull()
    expect(clashNote(['09.30'])).toBe('Defrost 09.30 bentrok dengan jam bongkar')
    expect(clashNote(['09.30', '14.00'])).toBe('Defrost 09.30 dan 14.00 bentrok dengan jam bongkar')
    expect(clockWIB('2026-12-03T14:41:00.000Z')).toBe('21.41')
  })

  test('garis: celah > 20 menit memutus, ruas di luar target terpisah', () => {
    const from = Date.parse('2026-12-03T00:00:00Z')
    const pts = ['00:10', '00:20', '00:30', '01:30'].map((t, i) => ({ ts: `2026-12-03T${t}:00.000Z`, c: [-20, -17, -20, -20][i] }))
    const { line, out } = linePaths('frozen', pts, from, from + 86_400_000, (c) => -c)
    expect(line.match(/M/g)).toHaveLength(2)
    expect(out.match(/M/g)).toHaveLength(2) // dua ruas menyentuh −17
  })

  test('ringkasan pembaca layar', () => {
    expect(chartSummary({
      warehouseName: 'Gudang Kejayan', zone: 'frozen', readings: [{ c: -21 }, { c: -17.5 }], currentC: -20.9,
      defrostTimes: ['03.30', '09.30'], clashTimes: ['09.30'], status: 'Normal',
    })).toBe('Gudang Kejayan, ruang frozen, 24 jam terakhir. Terendah −21,0 °C, tertinggi −17,5 °C, kini −20,9 °C (Normal). '
      + 'Di luar target 10 menit. Defrost pukul 03.30, 09.30. Defrost 09.30 bentrok dengan jam bongkar.')
  })
})

describe('kepala grafik suhu', () => {
  test('Normal dengan lonjakan pendek menyebut menitnya; Normal bersih dan Menyimpang tidak berubah', () => {
    expect(roomHeadline('Normal', 'Normal', 'chilled', [{ c: 5 }, { c: 9.1 }, { c: 5 }])).toBe('Normal · sempat 10 menit di luar target')
    expect(roomHeadline('Normal', 'Normal', 'frozen', [{ c: -20 }, { c: -19 }])).toBe('Normal')
    expect(roomHeadline('Sempat menyimpang · kini normal', 'Normal', 'chilled', [{ c: 9.5 }])).toBe('Sempat menyimpang · kini normal')
  })
})
