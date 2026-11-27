import type { FefoStatus } from '@/lib/domain/fefo'
import { daysLeftStamp } from '@/lib/tower-view'

/** Tinta stempel per status (garis + teks). Expired: blok gelap terisi, seperti cap "EXP". */
const INK: Record<FefoStatus, string> = {
  merah: 'border-kritis text-kritis-ink',
  kuning: 'border-waspada text-waspada-ink',
  hijau: 'border-aman-ink/60 text-aman-ink',
  hitam: 'border-expired bg-expired text-white',
}

/**
 * Stempel "hari lagi" — signature dasbor. Dipakai di mana pun satu batch tampil (callout, detail, daftar, Advisor),
 * tidak di tempat lain. Angka + satuan selalu tertulis (bukan hanya warna).
 */
export function Stamp({ b, size = 'md', className = '' }: {
  b: { status: FefoStatus; daysLeft: number; damaged: boolean }; size?: 'md' | 'lg'; className?: string
}) {
  const s = daysLeftStamp(b)
  const word = s.figure.length > 3
  return (
    <span
      data-stamp
      className={`inline-flex shrink-0 flex-col items-center justify-center rounded-[6px] border-[1.5px] text-center ${INK[b.status]} ${
        size === 'lg' ? 'h-14 w-16' : 'h-10 w-12'
      } ${className}`}
    >
      <span className={`font-medium tabular-nums ${word ? 'text-[12px] leading-4' : size === 'lg' ? 'text-[22px] leading-6' : 'text-[16px] leading-4'} ${s.figure === 'EXP' ? 'font-mono tracking-[0.04em]' : ''}`}>
        {s.figure}
      </span>
      <span className={`${size === 'lg' ? 'text-[11px]' : 'text-[10px]'} leading-3 ${b.status === 'hitam' ? 'text-white/75' : ''}`}>{s.short}</span>
    </span>
  )
}
