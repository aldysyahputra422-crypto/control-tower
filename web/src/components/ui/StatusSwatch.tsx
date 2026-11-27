import type { FefoStatus } from '@/lib/domain/fefo'

/** Isian balok per status: hatch = Expired, vermilion = Kritis, oker = Waspada, sage pucat = Aman (mundur). */
export const STATUS_FILL: Record<FefoStatus, string> = {
  hitam: 'hatch-expired',
  merah: 'bg-kritis',
  kuning: 'bg-waspada',
  hijau: 'bg-aman shadow-[inset_0_0_0_1px_rgb(85_119_112/0.35)]',
}

/** Contoh warna kecil untuk legenda; selalu diletakkan di samping kata statusnya (bukan penanda tunggal). */
export function StatusSwatch({ s }: { s: FefoStatus }) {
  return <span aria-hidden className={`h-[9px] w-4 shrink-0 rounded-[2px] ${STATUS_FILL[s]}`} />
}
