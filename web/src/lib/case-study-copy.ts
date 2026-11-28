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
    'Masalah, tindakan gudang, dan dampaknya dalam Rupiah di 4 gudang produk dingin fiktif di Jawa Timur.',
}

export const HERO = {
  eyebrow: 'Studi kasus · 2 menit baca',
  title: 'Control tower untuk 4 gudang produk dingin di Jawa Timur',
  lede:
    'Manajer distribusi melihat semuanya di satu layar: batch yang harus keluar dulu beserta nilainya, rute yang terlambat, dan truk yang boleh bongkar hari ini. Perusahaannya fiktif. Pola keterlambatan diambil dari data asli, sisanya simulasi.',
}

export const PROBLEM = {
  heading: 'Masalah',
  items: [
    {
      lead: 'Stok kedaluwarsa di rak.',
      body: 'Yoghurt hanya tahan 45 hari. Kalau urutan keluarnya tidak dijaga (FEFO: yang kedaluwarsa duluan, keluar duluan), stok lewat tanggal dan harus dibuang.',
    },
    {
      lead: 'Truk menginap.',
      body: 'Satu gudang sanggup membongkar 2 truk sehari. Truk ketiga menunggu sampai besok, dan perusahaan membayar biaya menginapnya (demurrage).',
    },
    {
      lead: 'Jam truk terbuang.',
      body: 'Rute yang rutin terlambat menambah jam sewa truk berpendingin. Kalau stok di sistem tidak cocok dengan rak, keputusan kirim ikut meleset.',
    },
  ],
}

export const APPROACH = {
  heading: 'Apa yang dikerjakan gudang',
  flowLabel: 'Rutinitas harian',
  flow: [
    { name: 'Pagi', note: 'cek rak, suhu, dan truk di satu layar' },
    { name: 'Keluarkan', note: 'batch paling kiri di rak dikirim lebih dulu' },
    { name: 'Pindahkan', note: 'stok Kritis ke gudang yang lebih laku' },
    { name: 'Atur truk', note: 'maksimal 2 bongkar per gudang per hari' },
    { name: 'Kabari sopir', note: 'diterima atau pindah tanggal, lewat WhatsApp' },
  ],
  decisionsHeading: 'Aturan yang dipegang',
  decisions: [
    {
      lead: 'Truk ketiga selalu ditolak.',
      body: 'Portal menolak pendaftaran ketiga di hari yang sama, juga saat dua sopir mendaftar bersamaan. Kami mencobanya 20 kali, dan selalu hanya satu yang masuk.',
    },
    {
      lead: 'Nomor surat jalan jadi kode booking.',
      body: 'Kode berlaku sehari sebelum sampai 3 hari sesudah rencana kirim. Sopir yang ditolak cukup memilih tanggal lain dengan surat jalan yang sama.',
    },
    {
      lead: 'Setiap saran punya hitungan.',
      body: 'Saran keluar dari aturan tetap, lengkap dengan alasan dan nilai Rupiahnya. Mutasi stok selalu mengambil batch yang paling dulu kedaluwarsa.',
    },
    {
      lead: 'Foto sopir diolah di HP.',
      body: 'HP sopir mengubah foto plat jadi gambar 3 warna sebelum mengirimnya. Wajah jadi samar, tapi masih mungkin dikenali.',
    },
  ],
}

export const WHATSAPP = {
  heading: 'Kabar ke sopir',
  lead: 'Sopir langsung menerima kabar lewat WhatsApp: diterima dengan Gate Pass, atau ditolak dengan jadwal pengganti.',
  accepted: 'Diterima · dapat Gate Pass',
  rejected: 'Ditolak · dapat jadwal pengganti',
  contact: 'Admin Gudang Dingin',
  note: 'Contoh pesan. Isinya sama dengan yang dikirim portal; nama, plat, dan tanggal hanya contoh.',
}

export const IMPACT = {
  heading: 'Dampak di data demo',
  intro:
    'Angka di bawah dihitung ulang setiap halaman dibuka, dari data yang sama dengan dasbor. Datanya simulasi, jadi anggap ini ukuran yang dipantau, belum penghematan nyata.',
  var: {
    label: 'Stok terancam rugi (Value at Risk)',
    detail: (n: CaseStudyNumbers) =>
      `${n.batchesAtRisk} batch Kritis (≤ 30 hari lagi) atau Expired, ${formatPct(n.valueAtRisk / n.stockValue)} dari nilai stok ${formatRupiah(n.stockValue)}.`,
  },
  demurrage: {
    label: 'Biaya truk menginap yang dicegah',
    detail: (n: CaseStudyNumbers) =>
      `${n.demurrage.trucks} truk ditolak sistem dalam ${n.rangeDays} hari × ${formatRupiah(DEMURRAGE_COST_PER_NIGHT).replace(" ", "\u00a0")}/malam (asumsi biaya menginap).`,
  },
  accuracy: {
    label: 'Akurasi stok',
    detail: (n: CaseStudyNumbers) => {
      const base = 'Stok sistem dibanding hitungan fisik, 4 gudang. Target ≥ 98,0% (asumsi).'
      if (n.lowAccuracy.length === 0) return `${base} Semua gudang mencapai target.`
      return `${base} ${n.lowAccuracy.join(', ')} di bawah target: jadwalkan hitung ulang rak.`
    },
  },
  routes: {
    label: 'Rute terlambat',
    value: (n: CaseStudyNumbers) => `${n.slowRoutes.length} dari ${n.routesTotal}`,
    unit: 'rute',
    line: (r: CaseStudyNumbers['slowRoutes'][number]) =>
      `${r.label.replace('Pabrik ', '')}: ${formatDecimal1(r.avgHours)} jam vs target ${formatDecimal1(r.targetHours)} jam (${formatDelay(r.delayPct)})`,
    note: 'Simulasi sengaja membuatnya lambat: koridor terpanjang (85 km) dan tol Porong–Waru yang padat.',
  },
  adviceHeading: 'Tindakan teratas hari ini',
  adviceImpact: (label: string, rp: number) => `${label}: ${formatRupiah(rp)}`,
}

export const PROVENANCE = {
  heading: 'Asal data',
  intro: 'Hanya dua baris yang berasal dari data asli. Sisanya simulasi.',
  columns: ['Data', 'Sumber', 'Catatan'] as const,
  rows: [
    {
      data: 'Pola keterlambatan pengiriman',
      source: 'Asli (DataCo)',
      real: true,
      note: 'Perbandingan waktu kirim aktual dengan jadwal. Polanya dikalikan target jam tiap rute di Jawa Timur.',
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
      note: '55% Aman, 25% Waspada, 15% Kritis, 5% Expired. Sengaja dibuat buruk supaya semua status muncul.',
    },
    { data: 'Suhu tiap 10 menit per zona', source: 'Simulasi', real: false, note: 'Dua penyimpangan sengaja dipasang: Sidoarjo chilled dan Mojokerto frozen.' },
    {
      data: 'Pengiriman pabrik → gudang, surat jalan',
      source: 'Simulasi, pola telat dari DataCo',
      real: false,
      note: 'Dasar angka lead time dan pengecekan kode booking.',
    },
    { data: 'Penolakan truk 30 hari', source: 'Simulasi', real: false, note: 'Dasar angka biaya menginap yang dicegah.' },
    {
      data: 'Cycle count, rusak/retur',
      source: 'Simulasi',
      real: false,
      note: 'Disetel ke target akurasi tiap gudang; rusak ±0,6%, retur ±0,4%.',
    },
    { data: 'Jadwal truk awal', source: 'Simulasi', real: false, note: 'Beberapa tanggal sudah penuh 2/2 supaya Anda bisa mencoba penolakan.' },
  ],
  detailsLabel: 'Asumsi lengkap dan cara kerja teknisnya ada di',
  detailsLink: 'README di GitHub',
  detailsPath: 'README.md',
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

export const LIMITS = {
  heading: 'Keterbatasan',
  items: [
    'Hampir semua data simulasi. Angka Rupiah di sini belum hasil gudang nyata.',
    'Belum siap dipakai harian: belum ada login per jabatan dan belum tersambung ke ERP.',
    'Di demo online, pesan WhatsApp hanya ditampilkan dan tidak benar-benar terkirim.',
    'Foto 3 warna tidak menjamin wajah sopir tak dikenali.',
    'Ambang akurasi 98%, batas rusak/retur 2%, dan Rp 750.000/malam adalah asumsi kami, belum standar resmi.',
  ],
}

export const CREDITS = {
  heading: 'Kredit',
  items: [
    { name: 'DataCo Smart Supply Chain', by: 'Constante, Silva & Pereira', license: 'CC BY 4.0', url: 'https://data.mendeley.com/datasets/8gx2fvg2k6/5' },
    { name: 'Metode desain unslop', by: 'Damir Sokolovsky', license: 'CC BY 4.0', url: 'https://x.com/heydamir', use: 'arah visual dasbor' },
    { name: 'OpenWA', by: 'rmyndharis', license: 'MIT', url: 'https://github.com/rmyndharis/OpenWA', use: 'pengiriman WhatsApp' },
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
