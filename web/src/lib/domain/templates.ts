import { MAX_TRUCKS_PER_DAY } from './constants'

export function waAccepted(v: {
  nama: string; plat: string; gudang: string; tanggal: string; jam: string; kode: string
}): string {
  return [
    `Halo Pak ${v.nama}, pendaftaran truk ${v.plat} DITERIMA.`,
    `Gudang: ${v.gudang}`,
    `Tanggal: ${v.tanggal}`,
    `Jam bongkar: ${v.jam}`,
    `Kode Gate Pass: ${v.kode}`,
    'Tunjukkan kode ini ke satpam saat masuk. Datang tepat waktu ya, Pak.',
  ].join('\n')
}

/** Satu baris slot pengganti di pesan penolakan (dipakai API dan contoh chat di studi kasus). */
export function waAlternative(v: { tanggal: string; gudang: string; jam: string; cadangan?: boolean }): string {
  return `${v.tanggal}, Gudang ${v.gudang}, jam ${v.jam}` + (v.cadangan ? ' (perlu konfirmasi admin logistik)' : '')
}

export function waRejected(v: {
  nama: string; gudang: string; tanggal: string; alternatif: string[]; link: string
}): string {
  const kuota = `${MAX_TRUCKS_PER_DAY}/${MAX_TRUCKS_PER_DAY}`
  const slot = v.alternatif.length === 0
    ? ['Belum ada slot kosong dalam 3 hari ke depan. Hubungi admin logistik.']
    : ['Slot yang masih kosong:', ...v.alternatif.map((a, i) => `${i + 1}. ${a}`)]
  return [
    `Halo Pak ${v.nama}, mohon maaf, kuota truk di ${v.gudang} tanggal ${v.tanggal} sudah PENUH (${kuota}).`,
    'Truk tidak boleh menginap atau menunggu di area gudang.',
    ...slot,
    `Silakan daftar ulang di ${v.link}. Terima kasih, Pak.`,
  ].join('\n')
}
