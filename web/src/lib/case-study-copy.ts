/**
 * Semua teks halaman /studi-kasus ada di sini supaya pemilik proyek bisa mengubah kata-katanya tanpa
 * menyentuh tata letak. Angka TIDAK ditulis di sini: fungsi di bawah menerima angka hidup dari
 * `getTowerData` (lewat `caseStudyNumbers`) dan hanya merangkai kalimatnya.
 *
 * Aturan gaya: kalimat pendek, angka dengan satuan, tanpa klaim yang tidak bisa diperiksa,
 * data simulasi selalu disebut simulasi.
 */
import type { CaseStudyNumbers } from './case-study'
import { DEMURRAGE_COST_PER_NIGHT } from './domain/constants'
import { formatDecimal1, formatDelay, formatPct, formatRupiah } from './format'

/** Repo publik. null → teks "menyusul", bukan tautan mati. */
export const REPO_URL: string | null = 'https://github.com/aldysyahputra422-crypto/control-tower'
/** Cabang yang berisi kode (main hanya berisi dokumen awal); dipakai untuk tautan file. */
export const REPO_BRANCH = 'feat/control-tower'
export const LIVE_URL = 'https://control-tower-gudang-dingin.netlify.app'

export const META = {
  title: 'Studi kasus · Control Tower Gudang Dingin Jawa Timur',
  description:
    'Masalah, pendekatan, dan dampak dalam Rupiah dari control tower 4 gudang cold-chain fiktif di Jawa Timur, plus asal data.',
}

export const HERO = {
  eyebrow: 'Studi kasus · ringkasan 2 menit: Masalah dan Dampak',
  title: 'Control tower untuk 4 gudang produk dingin di Jawa Timur',
  lede:
    'Satu layar untuk manajer distribusi: batch mana yang segera kedaluwarsa dan berapa Rupiah nilainya, rute mana yang terlambat, dan truk mana yang boleh bongkar hari ini. Perusahaannya fiktif; pola keterlambatan dari data asli, sisanya simulasi.',
}

export const PROBLEM = {
  heading: 'Masalah',
  items: [
    {
      lead: 'Stok kedaluwarsa di rak.',
      body: 'Yoghurt tahan 45 hari. Tanpa urutan keluar yang jelas (FEFO: first expired, first out), stok lewat tanggal lalu dibuang.',
    },
    {
      lead: 'Truk menginap.',
      body: 'Gudang sanggup membongkar 2 truk per hari. Truk ketiga menunggu sampai besok, dan biaya menunggunya (demurrage) ditanggung perusahaan.',
    },
    {
      lead: 'Biaya logistik yang tidak terlihat.',
      body: 'Rute yang rutin terlambat menambah jam sewa truk berpendingin. Stok sistem yang tidak cocok dengan rak membuat semua keputusan di atas meleset.',
    },
  ],
}

export const APPROACH = {
  heading: 'Pendekatan',
  flowLabel: 'Alur data',
  flow: [
    { name: 'DataCo', note: 'data asli: pola telat kirim' },
    { name: 'Pipeline Python', note: 'bersihkan, simulasi, seed CSV' },
    { name: 'Postgres', note: 'stok, jadwal, kuota truk' },
    { name: 'Next.js', note: 'dasbor, portal sopir, API' },
    { name: 'WhatsApp', note: 'OpenWA lokal · pratinjau online' },
  ],
  decisionsHeading: 'Keputusan desain yang bisa diperiksa',
  decisions: [
    {
      lead: 'Kuota dijaga database, bukan tampilan.',
      body: 'Advisory lock Postgres + batasan unik (gudang, tanggal, slot). Diuji 20× dengan dua pendaftaran serentak untuk slot terakhir: selalu tepat satu yang lolos.',
    },
    {
      lead: 'Kode booking = nomor surat jalan.',
      body: 'Berlaku rencana −1 s.d. +3 hari, jadi sopir yang ditolak bisa langsung pindah tanggal dengan surat jalan yang sama.',
    },
    {
      lead: 'Advisor berbasis aturan, bukan AI.',
      body: 'Tiap saran punya alasan dalam angka dan nilai Rupiah. Mutasi stok mengisi kekurangan gudang tujuan dari batch yang paling dulu kedaluwarsa, tanpa saran ganda.',
    },
    {
      lead: 'Foto sopir tidak meninggalkan HP.',
      body: 'Foto plat diubah jadi gambar 3 nada di browser sebelum diunggah. Detail wajah berkurang, tetapi ini bukan anonimisasi sempurna.',
    },
    {
      lead: 'Demo online tidak bisa dirusak pengunjung.',
      body: 'Tiap pengunjung punya sandbox sendiri dan melihat pratinjau WhatsApp. Kirim WA sungguhan berjalan lokal lewat OpenWA (Baileys).',
    },
    {
      lead: 'Keterbacaan diuji dua penguji AI.',
      body: 'Keduanya tanpa konteks, hanya dari screenshot, menjawab 10/10 pertanyaan awam ("Gudang mana paling berisiko rugi?"). Belum menggantikan uji dengan pengguna sungguhan.',
    },
  ],
}

export const IMPACT = {
  heading: 'Dampak di data demo',
  intro:
    'Dihitung saat halaman dibuka, dari data yang sama dengan dasbor. Datanya simulasi: angka ini menunjukkan apa yang diukur alat, bukan penghematan nyata.',
  var: {
    label: 'Value at Risk',
    detail: (n: CaseStudyNumbers) =>
      `${n.batchesAtRisk} batch Kritis (≤ 30 hari lagi) atau Expired, ${formatPct(n.valueAtRisk / n.stockValue)} dari nilai stok ${formatRupiah(n.stockValue)}.`,
  },
  demurrage: {
    label: 'Demurrage yang dihindari (simulasi)',
    detail: (n: CaseStudyNumbers) =>
      `${n.demurrage.trucks} truk ditolak sistem dalam ${n.rangeDays} hari × ${formatRupiah(DEMURRAGE_COST_PER_NIGHT).replace(" ", "\u00a0")}/malam (asumsi biaya menginap).`,
  },
  accuracy: {
    label: 'Akurasi stok',
    detail: (n: CaseStudyNumbers) => {
      const base = 'Stok sistem vs hitungan fisik, 4 gudang. Target ≥ 98,0% (asumsi).'
      if (n.lowAccuracy.length === 0) return `${base} Semua gudang mencapai target.`
      return `${base} ${n.lowAccuracy.join(', ')} di bawah target → Advisor minta hitung ulang.`
    },
  },
  routes: {
    label: 'Rute terlambat',
    value: (n: CaseStudyNumbers) => `${n.slowRoutes.length} dari ${n.routesTotal}`,
    unit: 'rute',
    line: (r: CaseStudyNumbers['slowRoutes'][number]) =>
      `${r.label.replace('Pabrik ', '')}: ${formatDecimal1(r.avgHours)} jam vs target ${formatDecimal1(r.targetHours)} jam (${formatDelay(r.delayPct)})`,
    note: 'Sengaja dibuat lambat di simulasi: koridor terpanjang (85 km) dan tol Porong–Waru yang padat.',
  },
  adviceHeading: 'Aksi teratas dari Advisor saat ini',
  adviceImpact: (label: string, rp: number) => `${label}: ${formatRupiah(rp)}`,
}

export const PROVENANCE = {
  heading: 'Asal data',
  intro: 'Mana yang asli, mana yang simulasi.',
  columns: ['Data', 'Sumber', 'Catatan'] as const,
  rows: [
    {
      data: 'Pola keterlambatan pengiriman',
      source: 'Asli (DataCo)',
      real: true,
      note: 'Rasio waktu kirim aktual/jadwal (p10 0,6 · median 1,25 · p90 2,0). Tiap rute memakai pita kuantil tetap, dikalikan target jam rute Jatim.',
    },
    {
      data: 'Pola pesanan per hari',
      source: 'Asli (DataCo)',
      real: true,
      note: 'Hampir datar (±1% antar hari), jadi praktis tidak berpengaruh.',
    },
    { data: '20 SKU dingin dan harga Rp', source: 'Simulasi', real: false, note: 'Nama dan harga pokok per karton fiktif.' },
    {
      data: 'Batch, kedaluwarsa, stok per gudang',
      source: 'Simulasi',
      real: false,
      note: '55% Aman, 25% Waspada, 15% Kritis, 5% Expired: sengaja buruk agar semua status terlihat.',
    },
    { data: 'Suhu tiap 10 menit per zona', source: 'Simulasi', real: false, note: 'Dua penyimpangan ditanam: Sidoarjo chilled dan Mojokerto frozen.' },
    {
      data: 'Pengiriman pabrik → gudang, surat jalan',
      source: 'Simulasi, pola telat dari DataCo',
      real: false,
      note: 'Sumber KPI lead time dan validasi kode booking.',
    },
    { data: 'Penolakan truk 30 hari', source: 'Simulasi', real: false, note: 'Sumber angka demurrage yang dihindari.' },
    {
      data: 'Cycle count, rusak/retur',
      source: 'Simulasi',
      real: false,
      note: 'Dikalibrasi ke target akurasi per gudang; rusak ±0,6%, retur ±0,4%.',
    },
    { data: 'Jadwal truk awal', source: 'Simulasi', real: false, note: 'Beberapa tanggal sudah penuh 2/2 agar penolakan bisa dicoba.' },
  ],
  files: ['pipeline/src/pipeline/simulate.py', 'pipeline/out/seed/SCHEMA.md', 'pipeline/notebooks/analysis.ipynb'],
}

export const ATTRIBUTION = {
  heading: 'Atribusi data',
  citation:
    'Constante, F., Silva, F., & Pereira, A. (2019). DataCo SMART SUPPLY CHAIN FOR BIG DATA ANALYSIS (V5). Mendeley Data.',
  datasetUrl: 'https://data.mendeley.com/datasets/8gx2fvg2k6/5',
  doi: '10.17632/8gx2fvg2k6.5',
  doiUrl: 'https://doi.org/10.17632/8gx2fvg2k6.5',
  license: 'CC BY 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  changes:
    'Diunduh lewat mirror Kaggle. Isinya pesanan ritel global 2015–2018, bukan produk dingin. Diolah: hanya kolom pengiriman dan pesanan, baris jadwal 0 hari dibuang, rasio dibatasi 0,6–2,5, lalu diskalakan ke rute Jawa Timur.',
}

/**
 * true setelah `web/public/demo-wa.mp4` ditambahkan. Bukan cek file saat runtime: di Netlify folder public/
 * tidak ada di bundel fungsi. Uji unit memastikan flag ini sama dengan keberadaan file.
 */
export const VIDEO_READY = false

export const VIDEO = {
  heading: 'Video demo WhatsApp',
  src: '/demo-wa.mp4',
  caption: 'Sopir mendaftar di portal, kuota penuh, lalu pesan penolakan berisi tanggal alternatif masuk ke WhatsApp.',
}

export const LIMITS = {
  heading: 'Keterbatasan',
  items: [
    'Hampir semua data simulasi; angka Rupiah bukan hasil gudang nyata.',
    'Bukan sistem produksi: tanpa login per peran, tanpa integrasi ERP.',
    'WA online hanya pratinjau; kirim sungguhan butuh OpenWA lokal (Baileys = klien tidak resmi).',
    'Foto 3 nada tidak menjamin wajah tak dikenali.',
    'Ambang akurasi 98%, batas rusak/retur 2%, dan Rp 750.000/malam adalah asumsi, bukan standar resmi.',
  ],
}

export const CREDITS = {
  heading: 'Kredit',
  items: [
    { name: 'DataCo Smart Supply Chain', by: 'Constante, Silva & Pereira', license: 'CC BY 4.0', url: 'https://data.mendeley.com/datasets/8gx2fvg2k6/5' },
    { name: 'Metode desain unslop', by: 'Damir Sokolovsky', license: 'CC BY 4.0', url: 'https://x.com/heydamir', use: 'arah visual dasbor' },
    { name: 'OpenWA', by: 'rmyndharis', license: 'MIT', url: 'https://github.com/rmyndharis/OpenWA', use: 'gateway WhatsApp lokal' },
  ],
}

export const LINKS = {
  dashboard: 'Buka dasbor',
  portal: 'Coba portal sopir',
  repo: 'Kode di GitHub',
  live: 'Live demo',
  github: 'GitHub',
  repoPending: 'Tautan GitHub menyusul',
}
