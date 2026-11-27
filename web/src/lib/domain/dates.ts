const TZ = 'Asia/Jakarta'

/** Tanggal hari ini di WIB sebagai 'YYYY-MM-DD' (bukan UTC). */
export function todayWIB(now: Date = new Date()): string {
  // locale sv-SE memberi format ISO YYYY-MM-DD
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now)
}

/** Tambah n hari ke tanggal 'YYYY-MM-DD' (aritmetika kalender murni). */
export function addDays(d: string, n: number): string {
  const [y, m, day] = d.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, day + n))
  return t.toISOString().slice(0, 10)
}

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

/** 'Rabu, 2 Des 2026'. Tabel sendiri agar tidak bergantung versi ICU ("Des" vs "Des."). */
export function formatTanggal(d: string): string {
  const [y, m, day] = d.split('-').map(Number)
  const dow = new Date(Date.UTC(y, m - 1, day)).getUTCDay()
  return `${HARI[dow]}, ${day} ${BULAN[m - 1]} ${y}`
}
