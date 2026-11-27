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

export function waRejected(v: {
  nama: string; gudang: string; tanggal: string; alternatif: string[]; link: string
}): string {
  return [
    `Halo Pak ${v.nama}, mohon maaf, kuota truk di ${v.gudang} tanggal ${v.tanggal} sudah PENUH (2/2).`,
    'Truk tidak boleh menginap atau menunggu di area gudang.',
    'Slot yang masih kosong:',
    ...v.alternatif.map((a, i) => `${i + 1}. ${a}`),
    `Silakan daftar ulang di ${v.link}. Terima kasih, Pak.`,
  ].join('\n')
}
