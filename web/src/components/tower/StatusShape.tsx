import type { FefoStatus } from '@/lib/domain/fefo'
import { FEFO_META, type Shape } from '@/lib/tower-view'

const PATH: Record<Shape, React.ReactNode> = {
  circle: <circle cx="5" cy="5" r="4" />,
  triangle: <path d="M5 0.8 9.4 9H0.6Z" />,
  diamond: <path d="M5 0.4 9.6 5 5 9.6 0.4 5Z" />,
  square: <rect x="1" y="1" width="8" height="8" rx="0.8" />,
}

/** Bentuk kecil penanda status FEFO (● ▲ ◆ ■), warna dari currentColor. */
export function StatusShape({ status, className = 'size-2' }: { status: FefoStatus; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 10 10" className={`shrink-0 ${className}`} fill="currentColor">
      {PATH[FEFO_META[status].shape]}
    </svg>
  )
}

/** Gaya kotak batch per status: latar tipis + garis status; hitam penuh (diblokir). Tinta gelap agar kontras. */
export const BOX_TONE: Record<FefoStatus, { box: string; shape: string }> = {
  hijau: { box: 'bg-hijau/15 text-ink ring-hijau/45', shape: 'text-hijau' },
  kuning: { box: 'bg-kuning/22 text-ink ring-kuning/70', shape: 'text-kuning' },
  merah: { box: 'bg-merah/18 text-ink ring-merah/60', shape: 'text-merah' },
  hitam: { box: 'bg-hitam text-white ring-hitam', shape: 'text-white' },
}
