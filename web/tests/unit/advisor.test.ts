import { describe, expect, test } from 'vitest'
import { buildAdvice, placeLabel, transferHours, type AdvisorInput } from '@/lib/domain/advisor'
import { addDays, formatTanggal } from '@/lib/domain/dates'

const TODAY = '2026-12-01'
const KJY_SBY = 'Gudang Kejayan (Pasuruan) → Gudang Surabaya (Surabaya) · ±62 km · ±2 jam'
const KM: Record<string, number> = {
  'KJY|SDA': 45, 'KJY|MJK': 65, 'KJY|SBY': 62, 'SDA|MJK': 40, 'SDA|SBY': 25, 'MJK|SBY': 50,
}
const km = (a: string, b: string) => (a === b ? 0 : (KM[`${a}|${b}`] ?? KM[`${b}|${a}`]))

const WAREHOUSES = [
  { code: 'KJY', name: 'Kejayan', city: 'Pasuruan' }, { code: 'SDA', name: 'Sidoarjo', city: 'Sidoarjo' },
  { code: 'MJK', name: 'Mojokerto', city: 'Mojokerto' }, { code: 'SBY', name: 'Surabaya', city: 'Surabaya' },
]

function empty(overrides: Partial<AdvisorInput> = {}): AdvisorInput {
  return {
    today: TODAY, warehouses: WAREHOUSES,
    skus: [{ code: 'YOG', name: 'Yoghurt Stroberi 200 ml', unitCostRp: 150_000 }],
    batches: [], avgDailyDemand: [], stock: [], distanceKm: km,
    routes: [], zones: [], occupancyNext7: [], cycleCounts: [],
    ...overrides,
  }
}

// 300 karton, sisa 18 hari, demand KJY 5/hari, SBY stok 10 demand 20/hari, unit 150.000, 62 km
function fixtureMutasi(overrides: Partial<AdvisorInput> = {}): AdvisorInput {
  return empty({
    batches: [{ id: 'B-0412', skuCode: 'YOG', warehouseCode: 'KJY', qtyCartons: 300, expiry: addDays(TODAY, 18), damaged: false }],
    avgDailyDemand: [
      { warehouseCode: 'KJY', skuCode: 'YOG', cartons: 5 },
      { warehouseCode: 'SBY', skuCode: 'YOG', cartons: 20 },
    ],
    stock: [
      { warehouseCode: 'KJY', skuCode: 'YOG', cartons: 300 },
      { warehouseCode: 'SBY', skuCode: 'YOG', cartons: 10 },
    ],
    ...overrides,
  })
}

describe('advisor: mutasi', () => {
  test('mutasi KJY→SBY dengan angka persis', () => {
    const a = buildAdvice(fixtureMutasi())
    expect(a[0]).toMatchObject({
      kind: 'mutasi', warehouseCode: 'KJY',
      title: 'Pindahkan 130 karton Yoghurt Stroberi 200 ml (batch B-0412) ke Gudang Surabaya',
      path: KJY_SBY,
      reason: 'Sisa umur 18 hari; di Kejayan baru habis dalam 60 hari.',
      impactRp: 130 * 150_000 - 130 * 62 * 120,
    })
  })

  test('saran mutasi membawa batch-nya (untuk stempel "hari lagi" di Advisor)', () => {
    const a = buildAdvice(fixtureMutasi())
    expect(a[0].batch).toEqual({ id: 'B-0412', daysLeft: 18, status: 'merah' })
  })

  test('FEFO: batch lebih awal di X mengurangi surplus dan menentukan m', () => {
    // A-1 (sisa 10 hari, 40 karton) di depan B-2 (sisa 18 hari, 100 karton); demand KJY 5/hari.
    // cumAhead(B-2) = 140; surplus = min(100, 140 − 5×18 = 50) = 50; m = floor(140/5) = 28.
    // Y = SBY: defisit 130, cap 20×18 → qty 50. A-1 sendiri (sisa 10): cumAhead 40, 40−50 < 0 → bukan kandidat.
    const base = fixtureMutasi()
    const a = buildAdvice(fixtureMutasi({
      batches: [
        { ...base.batches[0], id: 'A-1', qtyCartons: 40, expiry: addDays(TODAY, 10) },
        { ...base.batches[0], id: 'B-2', qtyCartons: 100, expiry: addDays(TODAY, 18) },
      ],
    }))
    expect(a).toHaveLength(1)
    expect(a[0]).toMatchObject({
      kind: 'mutasi',
      title: 'Pindahkan 50 karton Yoghurt Stroberi 200 ml (batch B-2) ke Gudang Surabaya',
      path: KJY_SBY,
      reason: 'Sisa umur 18 hari; di Kejayan baru habis dalam 28 hari.',
      impactRp: 50 * 150_000 - 50 * 62 * 120,
    })
  })

  test('stok LEBIH BELAKANG (kedaluwarsa lebih lama) di X tidak mengubah m', () => {
    const base = fixtureMutasi()
    const a = buildAdvice(fixtureMutasi({
      batches: [
        base.batches[0], // B-0412, 300 karton, sisa 18 hari
        { ...base.batches[0], id: 'Z-9', qtyCartons: 1000, expiry: addDays(TODAY, 200) },
      ],
      stock: [
        { warehouseCode: 'KJY', skuCode: 'YOG', cartons: 1300 },
        { warehouseCode: 'SBY', skuCode: 'YOG', cartons: 10 },
      ],
    }))
    expect(a[0]).toMatchObject({
      title: 'Pindahkan 130 karton Yoghurt Stroberi 200 ml (batch B-0412) ke Gudang Surabaya',
      path: KJY_SBY,
      reason: 'Sisa umur 18 hari; di Kejayan baru habis dalam 60 hari.',
    })
  })

  test('batch SKU sama yang sudah kedaluwarsa di depan tidak ikut antre FEFO (cumAhead)', () => {
    // X-0 sudah lewat (expiry kemarin, 500 karton) tidak bisa dijual: tanpa pengecualian, cumAhead(B-0412)
    // jadi 800 dan m = 160 hari. Hasil harus sama dengan tanpa X-0: 130 karton, habis dalam 60 hari.
    const base = fixtureMutasi()
    const a = buildAdvice(fixtureMutasi({
      batches: [
        { ...base.batches[0], id: 'X-0', qtyCartons: 500, expiry: addDays(TODAY, -1) },
        base.batches[0],
      ],
    }))
    expect(a).toHaveLength(1)
    expect(a[0]).toMatchObject({
      title: 'Pindahkan 130 karton Yoghurt Stroberi 200 ml (batch B-0412) ke Gudang Surabaya',
      path: KJY_SBY,
      reason: 'Sisa umur 18 hari; di Kejayan baru habis dalam 60 hari.',
      impactRp: 130 * 150_000 - 130 * 62 * 120,
    })
  })

  test('tidak ada saran mutasi bila dampak ≤ 0', () => {
    const a = buildAdvice(fixtureMutasi({ distanceKm: () => 5_000 }))
    expect(a.some((x) => x.kind === 'mutasi')).toBe(false)
  })

  test('batch hijau, rusak, atau hitam bukan kandidat', () => {
    const base = fixtureMutasi().batches[0]
    for (const b of [
      { ...base, expiry: addDays(TODAY, 200) }, // hijau
      { ...base, damaged: true },
      { ...base, expiry: addDays(TODAY, -1) }, // hitam
    ]) {
      expect(buildAdvice(fixtureMutasi({ batches: [b] }))).toEqual([])
    }
  })

  test('satu kartu per batch: pilih Y dengan dampak terbesar', () => {
    const a = buildAdvice(fixtureMutasi({
      avgDailyDemand: [
        { warehouseCode: 'KJY', skuCode: 'YOG', cartons: 5 },
        { warehouseCode: 'SBY', skuCode: 'YOG', cartons: 20 },
        { warehouseCode: 'SDA', skuCode: 'YOG', cartons: 20 },
      ],
      stock: [
        { warehouseCode: 'KJY', skuCode: 'YOG', cartons: 300 },
        { warehouseCode: 'SBY', skuCode: 'YOG', cartons: 10 },
        { warehouseCode: 'SDA', skuCode: 'YOG', cartons: 10 },
      ],
    }))
    const m = a.filter((x) => x.kind === 'mutasi')
    expect(m).toHaveLength(1)
    expect(m[0].title).toContain('ke Gudang Sidoarjo')
    expect(m[0].path).toBe('Gudang Kejayan (Pasuruan) → Gudang Sidoarjo (Sidoarjo) · ±45 km · ±1 jam') // 45 km < 62 km
  })

  test('dua batch satu SKU di X, Y kurang 58 karton → total saran ≤ 58, dampak tidak dihitung ganda', () => {
    // SBY: demand 10/hari, stok 12 → defisit ceil(70 − 12) = 58. KJY demand 1/hari.
    const a = buildAdvice(empty({
      batches: [
        { id: 'B-1', skuCode: 'YOG', warehouseCode: 'KJY', qtyCartons: 60, expiry: addDays(TODAY, 18), damaged: false },
        { id: 'B-2', skuCode: 'YOG', warehouseCode: 'KJY', qtyCartons: 60, expiry: addDays(TODAY, 27), damaged: false },
      ],
      avgDailyDemand: [
        { warehouseCode: 'KJY', skuCode: 'YOG', cartons: 1 },
        { warehouseCode: 'SBY', skuCode: 'YOG', cartons: 10 },
      ],
      stock: [
        { warehouseCode: 'KJY', skuCode: 'YOG', cartons: 120 },
        { warehouseCode: 'SBY', skuCode: 'YOG', cartons: 12 },
      ],
    }))
    const m = a.filter((x) => x.kind === 'mutasi')
    const qty = m.map((x) => Number(x.title.match(/Pindahkan (\d+) karton/)![1]))
    expect(qty.reduce((p, q) => p + q, 0)).toBeLessThanOrEqual(58)
    // B-1 (lebih dulu kedaluwarsa) dapat surplus-nya 42; B-2 hanya sisa defisit 16
    expect(m.map((x) => x.title.match(/batch (B-\d)/)![1]).sort()).toEqual(['B-1', 'B-2'])
    expect(m.find((x) => x.title.includes('B-1'))!.title).toContain('Pindahkan 42 karton')
    expect(m.find((x) => x.title.includes('B-2'))!.title).toContain('Pindahkan 16 karton')
    expect(m.reduce((p, x) => p + x.impactRp, 0)).toBe(58 * 150_000 - 58 * 62 * 120)
  })

  test('dua sumber berebut defisit SBY yang sama → batch yang paling cepat kedaluwarsa didahulukan', () => {
    const a = buildAdvice(empty({
      batches: [
        { id: 'K-1', skuCode: 'YOG', warehouseCode: 'KJY', qtyCartons: 100, expiry: addDays(TODAY, 20), damaged: false },
        { id: 'S-1', skuCode: 'YOG', warehouseCode: 'SDA', qtyCartons: 100, expiry: addDays(TODAY, 10), damaged: false },
      ],
      avgDailyDemand: [
        { warehouseCode: 'KJY', skuCode: 'YOG', cartons: 1 },
        { warehouseCode: 'SDA', skuCode: 'YOG', cartons: 1 },
        { warehouseCode: 'SBY', skuCode: 'YOG', cartons: 10 },
      ],
      stock: [
        { warehouseCode: 'KJY', skuCode: 'YOG', cartons: 100 },
        { warehouseCode: 'SDA', skuCode: 'YOG', cartons: 100 },
        { warehouseCode: 'SBY', skuCode: 'YOG', cartons: 12 },
      ],
    }))
    const m = a.filter((x) => x.kind === 'mutasi')
    expect(m).toHaveLength(1)
    expect(m[0].title).toBe('Pindahkan 58 karton Yoghurt Stroberi 200 ml (batch S-1) ke Gudang Surabaya')
    expect(m[0].path).toBe('Gudang Sidoarjo (Sidoarjo) → Gudang Surabaya (Surabaya) · ±25 km · ±1 jam')
    expect(m[0].toWarehouseCode).toBe('SBY')
  })

  test('Y dengan cover ≥ 7 hari tidak dipilih', () => {
    const a = buildAdvice(fixtureMutasi({
      stock: [
        { warehouseCode: 'KJY', skuCode: 'YOG', cartons: 300 },
        { warehouseCode: 'SBY', skuCode: 'YOG', cartons: 140 },
      ],
    }))
    expect(a).toEqual([])
  })
})

describe('advisor: urutan dan batas', () => {
  test('urut menurut impactRp dan maks. 6', () => {
    const skus = Array.from({ length: 7 }, (_, i) => ({ code: `S${i}`, name: `SKU ${i}`, unitCostRp: 100_000 }))
    const input = empty({
      skus,
      batches: skus.map((s, i) => ({
        id: `B-${i}`, skuCode: s.code, warehouseCode: 'KJY', qtyCartons: 40 + i * 10,
        expiry: addDays(TODAY, 18), damaged: false,
      })),
      avgDailyDemand: skus.flatMap((s) => [
        { warehouseCode: 'KJY', skuCode: s.code, cartons: 1 },
        { warehouseCode: 'SBY', skuCode: s.code, cartons: 20 },
      ]),
      stock: skus.map((s) => ({ warehouseCode: 'SBY', skuCode: s.code, cartons: 0 })),
    })
    const a = buildAdvice(input)
    expect(a).toHaveLength(6)
    expect(a.every((x) => x.kind === 'mutasi')).toBe(true)
    const impacts = a.map((x) => x.impactRp)
    expect(impacts).toEqual([...impacts].sort((x, y) => y - x))
    expect(new Set(impacts).size).toBe(6)
    // dampak terbesar = batch dengan qty terbesar (S6: surplus 100−18=82 → ...)
    expect(a[0].title).toContain('batch B-6')
  })

  test('seri dampak: urut jenis (mutasi, suhu, kuota, rute, akurasi) lalu judul', () => {
    const a = buildAdvice(empty({
      zones: [
        { warehouseCode: 'SDA', zone: 'frozen', status: 'menyimpang', batchValueRp: 1_000_000 },
        { warehouseCode: 'KJY', zone: 'frozen', status: 'menyimpang', batchValueRp: 1_000_000 },
      ],
      routes: [{ routeId: 'r1', label: 'A → B', avgHours: 13, targetHours: 10, trips30d: 10, warehouseCode: 'KJY', factoryName: 'Pabrik Gresik' }],
    }))
    // rute: 3 jam × 10 × 85.000 = 2.550.000 ; suhu 1.000.000 ×2
    expect(a.map((x) => x.kind)).toEqual(['rute', 'suhu', 'suhu'])
    expect(a[1].title < a[2].title).toBe(true)
    const tie = buildAdvice(empty({
      zones: [{ warehouseCode: 'KJY', zone: 'frozen', status: 'menyimpang', batchValueRp: 2_550_000 }],
      routes: [{ routeId: 'r1', label: 'A → B', avgHours: 13, targetHours: 10, trips30d: 10, warehouseCode: 'KJY', factoryName: 'Pabrik Gresik' }],
    }))
    expect(tie.map((x) => x.kind)).toEqual(['suhu', 'rute'])
  })
})

describe('advisor: rute', () => {
  test('rute > 20% lebih lambat', () => {
    const a = buildAdvice(empty({
      routes: [
        { routeId: 'r1', label: 'x', avgHours: 6, targetHours: 4, trips30d: 20, warehouseCode: 'KJY', factoryName: 'Pabrik Gresik', factoryCity: 'Gresik' },
        { routeId: 'r2', label: 'y', avgHours: 4.2, targetHours: 4, trips30d: 30, warehouseCode: 'SDA', factoryName: 'Pabrik Pandaan', factoryCity: 'Pasuruan' }, // 5%
      ],
    }))
    expect(a).toHaveLength(1)
    expect(a[0]).toMatchObject({
      kind: 'rute', warehouseCode: 'KJY',
      title: 'Rute Pabrik Gresik (Gresik) → Gudang Kejayan (Pasuruan) rata-rata 50% lebih lambat dari target',
      reason: 'Rata-rata 6 jam vs target 4 jam, 20 perjalanan dalam 30 hari.',
      impactRp: Math.round(2 * 20 * 85_000),
    })
  })
})

describe('advisor: suhu', () => {
  test('zona menyimpang dengan nilai batch', () => {
    const a = buildAdvice(empty({
      zones: [
        { warehouseCode: 'MJK', zone: 'chilled', status: 'menyimpang', batchValueRp: 42_500_000 },
        { warehouseCode: 'MJK', zone: 'frozen', status: 'normal', batchValueRp: 99_000_000 },
      ],
    }))
    expect(a).toEqual([{
      kind: 'suhu', warehouseCode: 'MJK',
      title: 'Cek cold room chilled di Gudang Mojokerto',
      reason: 'Suhu di luar rentang lebih dari 30 menit dalam 24 jam terakhir.',
      impactRp: 42_500_000,
      zone: 'chilled',
    }])
  })
})

describe('advisor: kuota', () => {
  test('okupansi ≥ 80% menyarankan hari terlonggar', () => {
    // 7 hari: used 2,2,2,2,2,1,1 → 12/14 = 85,7%, penuh 5 hari
    const used = [2, 2, 2, 2, 2, 1, 1]
    // hari terlonggar: yang paling sedikit terpakai, paling awal → hari ke-6 (indeks 5)
    const a = buildAdvice(empty({
      occupancyNext7: used.map((u, i) => ({ warehouseCode: 'SBY', date: addDays(TODAY, i + 1), used: u })),
    }))
    expect(a).toHaveLength(1)
    expect(a[0]).toMatchObject({
      kind: 'kuota', warehouseCode: 'SBY',
      title: `Geser kiriman pabrik untuk Gudang Surabaya ke ${formatTanggal(addDays(TODAY, 6))}`,
      reason: '5 dari 7 hari ke depan sudah penuh 2/2.',
      impactRp: 5 * 750_000,
    })
  })

  test('semua 7 hari penuh: tanpa tanggal, sarankan kurangi kiriman / buka slot', () => {
    const a = buildAdvice(empty({
      occupancyNext7: Array.from({ length: 7 }, (_, i) => ({ warehouseCode: 'SBY', date: addDays(TODAY, i + 1), used: 2 })),
    }))
    expect(a).toHaveLength(1)
    expect(a[0]).toMatchObject({
      kind: 'kuota', warehouseCode: 'SBY',
      title: 'Semua 7 hari ke depan penuh — kurangi kiriman atau buka slot tambahan',
      reason: 'Gudang Surabaya: 7 dari 7 hari ke depan sudah penuh 2/2.',
      impactRp: 7 * 750_000,
    })
    expect(a[0].title).not.toMatch(/\d{4}|Des|Nov/)
  })

  test('okupansi < 80% tidak memunculkan saran', () => {
    const used = [2, 2, 2, 1, 1, 1, 1] // 10/14 = 71%
    expect(buildAdvice(empty({
      occupancyNext7: used.map((u, i) => ({ warehouseCode: 'SBY', date: addDays(TODAY, i + 1), used: u })),
    }))).toEqual([])
  })
})

describe('advisor: akurasi', () => {
  test('akurasi SDA < 98% memunculkan saran cycle count', () => {
    const a = buildAdvice(empty({
      cycleCounts: [
        { warehouseCode: 'SDA', skuCode: 'YOG', systemQty: 100, physicalQty: 95 },
        { warehouseCode: 'SDA', skuCode: 'YOG', systemQty: 100, physicalQty: 100 },
        { warehouseCode: 'KJY', skuCode: 'YOG', systemQty: 100, physicalQty: 100 },
      ],
    }))
    expect(a).toEqual([{
      kind: 'akurasi', warehouseCode: 'SDA',
      title: 'Jadwalkan cycle count ulang di Gudang Sidoarjo',
      reason: 'Akurasi stok 97,5% (di bawah 98%).',
      impactRp: 5 * 150_000,
    }])
  })
})

describe('advisor: jalur dan waktu tempuh', () => {
  test('waktu mutasi = jarak ÷ 40 km/jam, dibulatkan, minimal 1 jam', () => {
    expect([10, 25, 45, 62, 85, 100].map(transferHours)).toEqual([1, 1, 1, 2, 2, 3])
  })

  test('label tempat: gudang dan pabrik dengan kota, tanpa awalan ganda', () => {
    expect(placeLabel('Gudang', 'Kejayan', 'Pasuruan')).toBe('Gudang Kejayan (Pasuruan)')
    expect(placeLabel('Pabrik', 'Pabrik Gresik', 'Gresik')).toBe('Pabrik Gresik (Gresik)')
    expect(placeLabel('Gudang', 'Sidoarjo')).toBe('Gudang Sidoarjo')
  })

  test('kota tidak diketahui: jalur tetap tertulis tanpa kurung', () => {
    const a = buildAdvice(fixtureMutasi({ warehouses: WAREHOUSES.map(({ code, name }) => ({ code, name })) }))
    expect(a[0].path).toBe('Gudang Kejayan → Gudang Surabaya · ±62 km · ±2 jam')
  })
})

describe('advisor: defrost', () => {
  const KJY_FROZEN = ['03:30', '09:30', '14:00', '21:00'].map((startTime) => ({ warehouseCode: 'KJY', zone: 'frozen' as const, startTime, minutes: 25 }))
  const KJY_CHILLED = ['05:00', '17:00'].map((startTime) => ({ warehouseCode: 'KJY', zone: 'chilled' as const, startTime, minutes: 20 }))
  const SDA_FROZEN = ['00:00', '06:00', '11:30', '18:00'].map((startTime) => ({ warehouseCode: 'SDA', zone: 'frozen' as const, startTime, minutes: 25 }))
  const zones = [
    { warehouseCode: 'KJY', zone: 'frozen' as const, status: 'normal' as const, batchValueRp: 431_734_000 },
    { warehouseCode: 'KJY', zone: 'chilled' as const, status: 'normal' as const, batchValueRp: 700_000_000 },
    { warehouseCode: 'SDA', zone: 'frozen' as const, status: 'normal' as const, batchValueRp: 500_000_000 },
  ]

  test('dua bentrokan di satu ruang jadi satu saran, nilai = stok ruang itu', () => {
    const a = buildAdvice(empty({ zones, defrost: [...KJY_FROZEN, ...KJY_CHILLED, ...SDA_FROZEN] }))
    expect(a).toEqual([{
      kind: 'defrost', warehouseCode: 'KJY', zone: 'frozen',
      title: 'Geser defrost ruang frozen Gudang Kejayan 09.30 → 11.30',
      reason: 'Bongkar truk membuka pintu cold room; defrost di jam itu membuat suhu mudah lepas. Jadwal 14.00 juga bentrok → 16.30.',
      impactRp: 431_734_000,
    }])
  })

  test('ruang di luar filter gudang tidak dinilai', () => {
    const a = buildAdvice(empty({ zones: zones.filter((z) => z.warehouseCode === 'SDA'), defrost: [...KJY_FROZEN, ...SDA_FROZEN] }))
    expect(a).toEqual([])
  })

  test('urutan seri: suhu lalu defrost lalu kuota', () => {
    const a = buildAdvice(empty({
      zones: [
        { warehouseCode: 'KJY', zone: 'frozen', status: 'normal', batchValueRp: 4_500_000 },
        { warehouseCode: 'SDA', zone: 'frozen', status: 'menyimpang', batchValueRp: 4_500_000 },
      ],
      defrost: KJY_FROZEN,
      // 6 hari penuh × 750.000 = 4.500.000 (seri dengan dua saran lain)
      occupancyNext7: Array.from({ length: 7 }, (_, i) => ({ warehouseCode: 'MJK', date: addDays(TODAY, i), used: i < 6 ? 2 : 1 })),
    }))
    expect(a.map((x) => x.kind)).toEqual(['suhu', 'defrost', 'kuota'])
  })
})
