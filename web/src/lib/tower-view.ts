/** Teks & aturan tampilan panel Control Tower (tanpa React; aman di server & klien). */
import type { AdviceKind } from '@/lib/domain/advisor'
import {
  ACCURACY_THRESHOLD, DEMURRAGE_COST_PER_NIGHT, LATE_ROUTE_THRESHOLD, TRANSPORT_COST_PER_CARTON_KM, WAREHOUSE_ORDER,
} from '@/lib/domain/constants'
import type { FefoStatus } from '@/lib/domain/fefo'
import { zoneInRange } from '@/lib/domain/kpi'
import { formatPct, formatRupiah } from '@/lib/format'

/**
 * §7.1 + §10.5: warna tidak pernah sendirian. Tiap pita FEFO punya kata, aturan, dan tindakan;
 * di rak, posisi (kiri = mendesak) dan arsiran Expired ikut membawa arti. Tidak ada glyph bentuk.
 */
export const FEFO_META: Record<FefoStatus, { word: string; rule: string; action: string; count: string }> = {
  hitam: { word: 'Expired', rule: '≤ 0 hari atau rusak', action: 'Blokir, karantina', count: 'batch expired' },
  merah: { word: 'Kritis', rule: '1–30 hari lagi', action: 'Mutasi atau clearance', count: 'batch kritis' },
  kuning: { word: 'Waspada', rule: '31–90 hari lagi', action: 'Keluarkan lebih dulu', count: 'batch waspada' },
  hijau: { word: 'Aman', rule: 'lebih dari 90 hari', action: 'Kirim normal', count: 'batch aman' },
}

/** Kiri → kanan di rak: paling mendesak dulu. */
export const FEFO_ORDER: readonly FefoStatus[] = ['hitam', 'merah', 'kuning', 'hijau']

type BatchLike = {
  id: string; skuName: string; qtyCartons: number; daysLeft: number; damaged: boolean; status: FefoStatus; valueRp: number
}

/**
 * Kata status untuk satu batch: selalu salah satu dari 4 kata FEFO_META (satu nama per status, §10.5).
 * "rusak" hanya muncul sebagai alasan (lihat batchTag), bukan sebagai status kelima.
 */
export function batchWord(b: Pick<BatchLike, 'status' | 'damaged'>): string {
  return FEFO_META[b.status].word
}

/**
 * Stempel "hari lagi" (signature dasbor): angka sisa hari dalam kotak bergaris tinta status,
 * seperti cap EXP di karton. Kedaluwarsa = 'EXP', rusak = 'Rusak'.
 */
export function daysLeftStamp(b: Pick<BatchLike, 'daysLeft' | 'damaged'>): { figure: string; unit: string; short: string } {
  // `short` = teks kecil di stempel; ditulis lengkap ("hari lagi", bukan "hari") agar tidak perlu ditebak
  if (b.damaged) return { figure: 'Rusak', unit: 'karantina', short: 'karantina' }
  if (b.daysLeft > 0) return { figure: String(b.daysLeft), unit: 'hari lagi', short: 'hari lagi' }
  if (b.daysLeft === 0) return { figure: 'EXP', unit: 'hari ini', short: 'hari ini' }
  return { figure: 'EXP', unit: `${-b.daysLeft} hari lalu`, short: `${-b.daysLeft} hari lalu` }
}

/** Label status singkat di callout: 'Kritis · 2 hari lagi', 'Expired · 5 hari lalu', 'Expired · rusak'. */
export function batchTag(b: Pick<BatchLike, 'status' | 'daysLeft' | 'damaged'>): string {
  if (b.damaged) return `${batchWord(b)} · rusak`
  const s = daysLeftStamp(b)
  return `${batchWord(b)} · ${s.figure === 'EXP' ? s.unit : `${s.figure} ${s.unit}`}`
}

/** Sisa umur dalam kalimat ("sisa 18 hari", "sisa 0 hari (kedaluwarsa 5 hari lalu)", "rusak"). */
export function batchRemaining(b: Pick<BatchLike, 'daysLeft' | 'damaged'>): string {
  if (b.damaged) return 'rusak'
  if (b.daysLeft > 0) return `sisa ${b.daysLeft} hari`
  return b.daysLeft === 0 ? 'sisa 0 hari (kedaluwarsa hari ini)' : `sisa 0 hari (kedaluwarsa ${-b.daysLeft} hari lalu)`
}

export function batchAriaLabel(b: BatchLike): string {
  return `Batch ${b.id}, ${b.skuName}, ${b.qtyCartons} karton, ${batchRemaining(b)}, ${batchWord(b)}, ${formatRupiah(b.valueRp)}`
}

// ── suhu ───────────────────────────────────────────────────────────────────────
export type ZoneName = 'chilled' | 'frozen'

export function formatCelsius(c: number | null): string {
  if (c === null || !Number.isFinite(c)) return '—'
  const body = Math.abs(Math.round(c * 10) / 10).toFixed(1).replace('.', ',')
  return `${c < 0 && body !== '0,0' ? '−' : ''}${body} °C`
}

export const ZONE_LABEL: Record<ZoneName, string> = { chilled: 'Chilled', frozen: 'Frozen' }

export function zoneTarget(zone: ZoneName): string {
  return zone === 'chilled' ? 'target 2–8 °C' : 'target ≤ −18 °C'
}

export const TEMP_WORD = { normal: 'Normal', menyimpang: 'Menyimpang', sempat: 'Sempat menyimpang' } as const

const DEVIATION = 'di luar target lebih dari 30 menit dalam 24 jam terakhir'

type ZoneReading = { zone: ZoneName; currentC: number | null; status: 'normal' | 'menyimpang' }

/**
 * Kata status suhu yang membedakan "masih" dan "sudah lewat" (status 24 jam + bacaan terakhir, tanpa logika baru):
 * 'Normal' · 'Sempat menyimpang · kini normal' · 'Menyimpang · masih di luar target' · 'Menyimpang' (tanpa bacaan).
 */
export function tempStatusWord(z: ZoneReading): string {
  if (z.status !== 'menyimpang') return TEMP_WORD.normal
  if (z.currentC === null || !Number.isFinite(z.currentC)) return TEMP_WORD.menyimpang
  return zoneInRange(z.zone, z.currentC) ? `${TEMP_WORD.sempat} · kini normal` : `${TEMP_WORD.menyimpang} · masih di luar target`
}

/** Keterangan di bawah zona yang Menyimpang (apa yang terjadi); keadaan sekarang ada di tempStatusWord. Null bila Normal. */
export function tempNote(z: ZoneReading): string | null {
  return z.status === 'menyimpang' ? DEVIATION : null
}

export function zoneLine(z: ZoneReading): string {
  return `${ZONE_LABEL[z.zone]} ${formatCelsius(z.currentC)} · ${tempStatusWord(z)}`
}

// ── advisor ────────────────────────────────────────────────────────────────────
/** Label jenis saran dan arti angka Rupiahnya (berbeda per aturan, lihat §7.5). */
export const ADVICE_KIND: Record<AdviceKind, { label: string; impact: string; note?: string }> = {
  mutasi: { label: 'Mutasi stok', impact: 'Bisa diselamatkan' },
  rute: { label: 'Rute lambat', impact: 'Biaya jam truk terbuang (30 hari)' },
  suhu: {
    label: 'Suhu',
    impact: 'Nilai semua stok di ruang ini',
    note: 'Angka ini bisa melebihi Value at Risk gudang, karena suhu yang lepas merusak semua barang di ruang itu.',
  },
  defrost: { label: 'Jadwal defrost', impact: 'Nilai stok di ruang ini · bisa dicegah' },
  kuota: { label: 'Kuota truk', impact: 'Biaya menginap yang bisa dicegah' },
  akurasi: { label: 'Akurasi stok', impact: 'Nilai selisih hitung' },
}

/** Zona saran suhu (field `zone` dari Advisor). */
export function adviceZone(a: { kind: AdviceKind; zone?: ZoneName }): ZoneName | null {
  return a.kind === 'suhu' ? a.zone ?? null : null
}

/** Label Rp saran; untuk suhu menyebut ruangnya ("ruang beku" / "ruang chilled"). */
export function adviceImpact(a: { kind: AdviceKind; zone?: ZoneName }): string {
  if (a.kind === 'defrost') {
    return a.zone === 'frozen' ? 'Nilai stok di ruang beku ini · bisa dicegah'
      : a.zone === 'chilled' ? 'Nilai stok di ruang chilled ini · bisa dicegah' : ADVICE_KIND.defrost.impact
  }
  if (a.kind !== 'suhu') return ADVICE_KIND[a.kind].impact
  const z = adviceZone(a)
  return z === 'frozen' ? 'Nilai semua stok di ruang beku ini'
    : z === 'chilled' ? 'Nilai semua stok di ruang chilled ini' : ADVICE_KIND.suhu.impact
}

// ── log gate-in ────────────────────────────────────────────────────────────────
export type BookingStatus = 'terjadwal' | 'tiba' | 'selesai' | 'tidak_datang'

export const BOOKING_STATUS: Record<BookingStatus, { word: string }> = {
  terjadwal: { word: 'Terjadwal' },
  tiba: { word: 'Tiba' },
  selesai: { word: 'Selesai' },
  tidak_datang: { word: 'Tidak datang' },
}

/**
 * Foto portal disimpan dengan ekstensi menurut content type saat diunggah (`p-<id>-truck.png`, lihat PHOTO_TYPES).
 * Hanya PNG yang berasal dari stilisasi 3 nada di HP sopir; jenis lain (klien lama) tidak boleh diklaim begitu.
 */
export function isStylisedPhoto(key: string | null | undefined): boolean {
  return !!key && /\.png$/i.test(key)
}

export function truckPhotoCaption(key: string): string {
  return isStylisedPhoto(key) ? 'Truk & plat nomor · diubah jadi gambar 3 warna di HP sopir' : 'Truk & plat nomor · foto dari sopir'
}

export const WA_STATUS: Record<string, string> = { terkirim: 'Terkirim', pratinjau: 'Pratinjau', gagal: 'Gagal' }

export function nextActions(s: BookingStatus): { to: BookingStatus; label: string }[] {
  if (s === 'terjadwal') return [{ to: 'tiba', label: 'Tandai tiba' }, { to: 'tidak_datang', label: 'Tidak datang' }]
  if (s === 'tiba') return [{ to: 'selesai', label: 'Selesai' }]
  return []
}

const whRank = (c: string) => {
  const i = (WAREHOUSE_ORDER as readonly string[]).indexOf(c)
  return i < 0 ? 99 : i
}

/** Hari ini (urut gudang, slot) · mendatang (tanggal naik) · sebelumnya (tanggal turun). */
export function splitGateLog<T extends { date: string; warehouseCode: string; slot: number }>(rows: T[], today: string) {
  const within = (a: T, b: T) => whRank(a.warehouseCode) - whRank(b.warehouseCode) || a.slot - b.slot
  return {
    today: rows.filter((r) => r.date === today).sort(within),
    upcoming: rows.filter((r) => r.date > today).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : within(a, b))),
    past: rows.filter((r) => r.date < today).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : within(a, b))),
  }
}

export type GateTab = 'today' | 'upcoming' | 'past'
export const GATE_TABS: readonly GateTab[] = ['today', 'upcoming', 'past']
export const GATE_PAGE = 10

type GateFull = {
  id: string; warehouseCode: string; warehouseName: string; date: string; slot: number; slotWindow: string
  driverName: string; phoneMasked: string; plate: string; gatePass: string
  photoTruckKey: string | null; photoDocKey: string | null; status: BookingStatus; waStatus: string; editable: boolean
}

/** Hanya kolom yang ditampilkan Log Gate-In (tanpa kode gudang, slot, SJ, waktu buat). */
export type GateRow = Pick<GateFull,
  'id' | 'warehouseName' | 'date' | 'slotWindow' | 'driverName' | 'phoneMasked' | 'plate' | 'gatePass'
  | 'photoTruckKey' | 'photoDocKey' | 'status' | 'waStatus' | 'editable'>

export function slimGateRow(r: GateRow): GateRow {
  return {
    id: r.id, warehouseName: r.warehouseName, date: r.date, slotWindow: r.slotWindow, driverName: r.driverName,
    phoneMasked: r.phoneMasked, plate: r.plate, gatePass: r.gatePass, photoTruckKey: r.photoTruckKey,
    photoDocKey: r.photoDocKey, status: r.status, waStatus: r.waStatus, editable: r.editable,
  }
}

/** Halaman pertama tiap tab + jumlah per tab: yang dikirim server ke klien (bukan seluruh log). */
export function gateLogFirstPage<T extends GateFull>(rows: T[], today: string, size: number = GATE_PAGE) {
  const g = splitGateLog(rows, today)
  return {
    counts: { today: g.today.length, upcoming: g.upcoming.length, past: g.past.length } as Record<GateTab, number>,
    rows: {
      today: g.today.slice(0, size).map(slimGateRow),
      upcoming: g.upcoming.slice(0, size).map(slimGateRow),
      past: g.past.slice(0, size).map(slimGateRow),
    } as Record<GateTab, GateRow[]>,
  }
}

/** Potongan satu tab untuk "Tampilkan 10 lagi". */
export function gateLogSlice<T extends GateFull>(rows: T[], today: string, tab: GateTab, offset: number, limit: number) {
  const list = splitGateLog(rows, today)[tab]
  return { total: list.length, rows: list.slice(offset, offset + limit).map(slimGateRow) }
}

// ── keterbacaan awam (§10.5): istilah, pembanding, arah baik-buruk ───────────────

/**
 * Ambang pembanding bila periode lalu tidak tersedia (seed mulai hari ini − 29, jadi pada rentang 30 hari
 * tidak ada periode lalu). Keduanya ASUMSI dan disebut begitu di teks "?".
 * - Akurasi ≥ 98%: ambang yang sama dengan aturan Advisor (§7.5); umum dipakai gudang ber-WMS.
 * - Rusak/retur ≤ 2%: batas wajar yang kami pilih untuk produk susu & beku; bukan standar resmi.
 */
export const KPI_LIMIT = { accuracyMin: ACCURACY_THRESHOLD, damageMax: 0.02 } as const

export const BETTER = { down: 'lebih rendah lebih baik', up: 'lebih tinggi lebih baik' } as const

export type Verdict = { text: string; ok: boolean }

/** 'target ≥ 98,0% · tercapai' / 'target ≥ 98,0% · di bawah target'. */
export function accuracyContext(v: number): Verdict {
  const ok = v >= KPI_LIMIT.accuracyMin
  return { ok, text: `target ≥ ${formatPct(KPI_LIMIT.accuracyMin)} · ${ok ? 'tercapai' : 'di bawah target'}` }
}

/** 'batas wajar ≤ 2,0% · dalam batas' / '… · melewati batas'. */
export function damageContext(v: number): Verdict {
  const ok = v <= KPI_LIMIT.damageMax
  return { ok, text: `batas wajar ≤ ${formatPct(KPI_LIMIT.damageMax)} · ${ok ? 'dalam batas' : 'melewati batas'}` }
}

/** Rata-rata vs target lead time: '16,0% lebih lambat dari target' / '4,2% lebih cepat dari target' / 'sesuai target'. */
export function leadTimeContext(avg: number, target: number): Verdict | null {
  if (!(target > 0) || !Number.isFinite(avg)) return null
  const d = avg / target - 1
  if (Math.abs(d) < 0.0005) return { ok: true, text: 'sesuai target' }
  return d > 0
    ? { ok: false, text: `${formatPct(d)} lebih lambat dari target` }
    : { ok: true, text: `${formatPct(-d)} lebih cepat dari target` }
}

/** Porsi dari seluruh nilai stok: '9,0% dari total nilai stok Rp 9,40 M'. */
export function shareOfStock(part: number, total: number): string | null {
  if (!(total > 0)) return null
  return `${formatPct(part / total)} dari total nilai stok ${formatRupiah(total)}`
}

/**
 * Penjelasan "?" untuk satu istilah: judul + 1–3 kalimat pendek. `hint` = keterangan satu baris di kartu.
 * `plain` = padanan awam 2–5 kata yang tampil di samping judul kartu (tanpa membuka "?").
 */
export type Term = { label: string; title: string; hint: string; body: readonly string[]; plain?: string }

/**
 * Satu sumber kosakata untuk semua istilah teknis di dasbor & portal (§10.5).
 * `label` dipakai sebagai nama tombol "?" ("Penjelasan: …").
 */
export const TERMS = {
  var: {
    label: 'Value at Risk', title: 'Apa itu Value at Risk?', plain: 'nilai terancam rugi',
    hint: 'Nilai stok Kritis dan Expired yang bisa jadi rugi.',
    body: [
      'Jumlah nilai (karton × harga pokok) semua batch Kritis (kedaluwarsa 1–30 hari lagi) dan Expired (sudah lewat atau rusak).',
      'Pembandingnya porsi dari seluruh nilai stok hari ini. Makin kecil, makin baik.',
    ],
  },
  waspada: {
    label: 'Nilai waspada', title: 'Apa itu nilai waspada?',
    hint: 'Stok 31–90 hari lagi: keluarkan lebih dulu.',
    body: [
      'Nilai stok yang kedaluwarsa 31–90 hari lagi. Kirim lebih dulu supaya tidak turun jadi Kritis.',
      'Angka ini tidak masuk Value at Risk.',
    ],
  },
  akurasi: {
    label: 'Akurasi stok', title: 'Apa itu akurasi stok?',
    hint: 'Stok di sistem dibanding hitungan fisik di rak.',
    body: [
      'Petugas menghitung ulang isi rak (cycle count); akurasi = 1 − selisih hitungan ÷ stok di sistem.',
      `Target ≥ ${formatPct(KPI_LIMIT.accuracyMin)} adalah asumsi kami; di bawah itu, jadwalkan hitung ulang.`,
      'Lebih tinggi lebih baik.',
    ],
  },
  retur: {
    label: 'Rusak/retur', title: 'Apa itu rusak/retur?',
    hint: 'Karton rusak atau diretur, dibagi semua karton yang diterima.',
    body: [
      'Karton yang rusak saat diterima ditambah karton yang diretur, dibagi semua karton yang diterima di periode ini.',
      `Batas wajar ≤ ${formatPct(KPI_LIMIT.damageMax)} adalah asumsi kami untuk produk dingin, belum standar resmi.`,
      'Lebih rendah lebih baik.',
    ],
  },
  leadTime: {
    label: 'Lead time', title: 'Apa itu lead time?', plain: 'lama perjalanan truk',
    hint: 'Lama truk dari pabrik sampai gudang.',
    body: [
      'Lama perjalanan truk dari berangkat di pabrik sampai tiba di gudang, dalam jam.',
      'Target = waktu rencana tiap rute menurut jaraknya; garis putus-putus = rata-rata target.',
      'Lebih rendah lebih baik.',
    ],
  },
  rute: {
    label: '5 rute paling lambat', title: 'Cara membaca 5 rute paling lambat',
    hint: 'Rute paling atas paling jauh dari target. Lebih rendah lebih baik.',
    body: [
      'Tiap baris satu rute pabrik → gudang; angkanya selisih rata-rata perjalanan dengan target rute itu, dalam persen.',
      `Batang hitam penuh = lebih dari ${formatPct(LATE_ROUTE_THRESHOLD)} di atas target; rute itu juga masuk daftar saran.`,
    ],
  },
  truk: {
    label: 'Truk hari ini', title: 'Kuota truk per gudang',
    hint: 'Maksimal 2 truk bongkar per gudang per hari.',
    body: [
      'Slot = jatah jam bongkar: pagi 08.00–11.00 dan siang 13.00–16.00. Tiap gudang menerima paling banyak 2 truk pemasok sehari.',
      'Portal menolak truk ketiga dan memberinya tanggal lain, jadi sopir tidak menunggu semalam (demurrage).',
    ],
  },
  demurrage: {
    label: 'Demurrage', title: 'Apa itu demurrage?', plain: 'biaya truk menginap',
    hint: 'Truk ketiga dapat tanggal lain, jadi gudang tidak membayar biaya menginap.',
    body: [
      'Demurrage = biaya truk yang terpaksa menginap karena belum bisa bongkar.',
      `Angka = truk yang ditolak portal di periode ini × ${formatRupiah(DEMURRAGE_COST_PER_NIGHT)} per malam (asumsi). Makin besar, makin banyak biaya yang dicegah.`,
    ],
  },
  fefo: {
    label: 'Rak FEFO', title: 'Apa itu FEFO?', plain: 'yang kedaluwarsa duluan, keluar duluan',
    hint: 'Keluarkan dari kiri. Satu balok = satu batch (satu kelompok produksi); makin kiri, makin dekat kedaluwarsa.',
    body: [
      'FEFO = First Expired, First Out: barang yang paling cepat kedaluwarsa dikirim lebih dulu.',
      'Tiap baris = rak satu gudang; balok diletakkan di tengah kelompok sisa harinya (klik untuk hari pastinya).',
      'Kritis + Expired = Value at Risk, yaitu nilai stok yang terancam jadi rugi.',
    ],
  },
  suhu: {
    label: 'Suhu', title: 'Chilled, Frozen, dan Menyimpang',
    hint: 'target chilled 2–8 °C, frozen ≤ −18 °C',
    body: [
      'Tiap gudang punya 2 zona dingin: Chilled 2–8 °C (susu, yoghurt, keju) dan Frozen ≤ −18 °C (es krim, makanan beku).',
      'Menyimpang = di luar target lebih dari 30 menit dalam 24 jam terakhir. Periksa pintu dan unit pendingin zona itu.',
    ],
  },
  minggu: {
    label: 'Tangani minggu ini', title: 'Apa yang masuk daftar ini?',
    hint: 'Kerjakan ini dulu: batch diblokir, lalu Kritis, sisa umur ≤ 7 hari. Klik baris untuk melihat baloknya.',
    body: [
      'Batch Expired (diblokir, jangan dikirim) dan batch Kritis yang kedaluwarsa dalam 7 hari.',
      'Angka di kotak = sisa hari sebelum kedaluwarsa.',
    ],
  },
  advisor: {
    label: 'Saran tindakan', title: 'Dari mana saran ini?',
    hint: 'Kerjakan dari atas: urutannya menurut Rupiah yang bisa diselamatkan. Cycle count = hitung ulang stok di rak.',
    body: [
      'Saran keluar dari aturan tetap yang bisa diperiksa, paling banyak 6, urut dari dampak Rupiah terbesar.',
      `Rupiah = perkiraan dampak; untuk mutasi: nilai stok yang terselamatkan dikurangi ongkos angkut (${formatRupiah(TRANSPORT_COST_PER_CARTON_KM)}/karton/km).`,
      'Cycle count = menghitung ulang stok fisik di rak lalu mencocokkannya dengan sistem.',
    ],
  },
  gate: {
    label: 'Log Gate-In', title: 'Apa itu Log Gate-In?', plain: 'truk yang masuk gudang',
    hint: 'Ubah status saat truk tiba atau selesai bongkar. Gate Pass = kode masuk yang sopir tunjukkan ke satpam.',
    body: [
      'Truk pemasok yang mendaftar bongkar; ubah statusnya saat truk tiba, selesai bongkar, atau tidak datang.',
      'Surat Jalan = dokumen kiriman pabrik, nomornya jadi kode booking; Gate Pass = kode masuk yang sopir terima saat disetujui.',
      'WhatsApp "Pratinjau" = pesan tidak benar-benar terkirim (demo); foto sopir sudah diubah jadi gambar 3 warna di HP, data contoh memakai ilustrasi truk.',
    ],
  },
  kodeBooking: {
    label: 'Kode booking', title: 'Apa itu kode booking?',
    hint: 'Nomor surat jalan dari pabrik, mis. SJ-PDN-24117.',
    body: [
      'Surat Jalan adalah dokumen kiriman dari pabrik. Nomornya dipakai sebagai kode booking.',
      'Kode harus untuk gudang yang dipilih dan tanggal yang dekat dengan rencana kirim (sehari sebelum s.d. 3 hari sesudah).',
    ],
  },
  cycleCount: {
    label: 'Cycle count', title: 'Apa itu cycle count?',
    hint: 'Hitung ulang stok fisik di rak, lalu cocokkan dengan sistem.',
    body: ['Cycle count = petugas menghitung ulang isi rak sebagian demi sebagian, lalu mencocokkannya dengan angka stok di sistem.'],
  },
  mutasi: {
    label: 'Mutasi stok', title: 'Apa itu mutasi stok?',
    hint: 'Kirim stok dari gudang yang lambat laku ke gudang yang lebih laku.',
    body: ['Mutasi stok = memindahkan karton antargudang supaya batch yang hampir kedaluwarsa habis terjual di gudang yang lebih laku.'],
  },
  ruteLambat: {
    label: 'Rute lambat', title: 'Apa itu rute lambat?',
    hint: 'Rute pabrik → gudang yang rata-ratanya jauh di atas target.',
    body: [`Rute lambat = rute pabrik → gudang yang rata-rata perjalanannya lebih dari ${formatPct(LATE_ROUTE_THRESHOLD)} di atas target dalam 30 hari.`],
  },
  defrost: {
    label: 'Defrost', title: 'Apa itu defrost?',
    hint: 'Pencairan bunga es di unit pendingin secara terjadwal.',
    body: ['Defrost = unit pendingin dimatikan sebentar sesuai jadwal untuk mencairkan bunga es, jadi suhu ruang naik sedikit.'],
  },
  lot: {
    label: 'Lot', title: 'Apa itu lot dan recall?',
    hint: 'Satu kali produksi di pabrik; bisa tersebar di beberapa gudang.',
    body: ['Lot = satu kali produksi di pabrik; recall = menahan atau menarik semua batch dari lot itu di semua gudang.'],
  },
  gatePass: {
    label: 'Gate Pass', title: 'Apa itu Gate Pass?',
    hint: 'Kode masuk yang sopir tunjukkan ke satpam.',
    body: ['Gate Pass = kode masuk yang sopir terima saat pendaftaran disetujui, lalu ditunjukkan ke satpam di gerbang gudang.'],
  },
  slot: {
    label: 'Kuota truk', title: 'Apa itu kuota dan slot?',
    hint: 'Jam bongkar 08.00–11.00 atau 13.00–16.00',
    body: [
      'Tiap gudang menerima paling banyak 2 truk per hari. Slot = jatah jam bongkar: pagi 08.00–11.00 atau siang 13.00–16.00.',
      'Bila penuh, pendaftaran ditolak dan Anda diberi tanggal lain, supaya tidak menunggu semalam di gudang.',
    ],
  },
} as const satisfies Record<string, Term>

export type TermKey = keyof typeof TERMS
