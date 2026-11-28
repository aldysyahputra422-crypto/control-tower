/**
 * Tur kunjungan pertama di dasbor: satu bagian disorot per langkah, latar digelapkan.
 * `target` menunjuk atribut `data-tour` di komponennya; langkah yang elemennya tidak ada dilewati.
 */
export type TourStep = { target: string; title: string; body: string }

/** Diisi saat tur ditutup di langkah mana pun; tombol "Cara membaca" tetap bisa memutarnya ulang. */
export const TOUR_SEEN_KEY = 'ct_tour_seen_v1'

export const TOUR_STEPS: readonly TourStep[] = [
  {
    target: '[data-tour="ringkasan"]',
    title: 'Baca angka ini dulu',
    body: 'Value at Risk = nilai stok Kritis dan Expired yang bisa jadi rugi. Di bawahnya: akurasi stok dan rusak/retur.',
  },
  {
    target: '[data-tour="rak"]',
    title: 'Rak FEFO per gudang',
    body: 'Satu balok = satu batch (satu kelompok produksi). Makin kiri, makin dekat kedaluwarsa. Keluarkan balok paling kiri lebih dulu.',
  },
  {
    target: '[data-tour="suhu"]',
    title: 'Suhu tiap zona',
    body: 'Chilled dan Frozen tiap gudang. Menyimpang artinya di luar target lebih dari 30 menit: periksa pintu dan unit pendingin.',
  },
  {
    target: '[data-tour="minggu"]',
    title: 'Tangani minggu ini',
    body: 'Expired dan rusak ada di baris atas, lalu Kritis yang tinggal 7 hari atau kurang. Klik baris untuk melihat baloknya di rak.',
  },
  {
    target: '[data-tour="truk"]',
    title: 'Truk hari ini',
    body: 'Tiap gudang bongkar paling banyak 2 truk sehari. Portal memberi truk ketiga tanggal lain, jadi sopir tidak menginap di gudang.',
  },
  {
    target: '[data-tour="saran"]',
    title: 'Saran tindakan',
    body: 'Saran paling atas menyelamatkan Rupiah terbesar. Kerjakan dari atas: pindahkan stok, cek cold room, atau hitung ulang rak.',
  },
]
