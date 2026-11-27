import type { FefoStatus } from '@/lib/domain/fefo'
import { formatPct, formatRupiah } from '@/lib/format'

const ORDER: { status: FefoStatus; label: string; fill: string; dot: string }[] = [
  { status: 'hitam', label: 'Hitam', fill: '#111111', dot: 'bg-hitam' },
  { status: 'merah', label: 'Merah', fill: '#D64545', dot: 'bg-merah' },
  { status: 'kuning', label: 'Kuning', fill: '#E8A317', dot: 'bg-kuning' },
  { status: 'hijau', label: 'Hijau', fill: '#2E9E5B', dot: 'bg-hijau' },
]

/** Komposisi nilai stok per status FEFO: satu batang bertumpuk + legenda. */
export function StockMix({ batches }: { batches: { status: FefoStatus; valueRp: number }[] }) {
  const total = batches.reduce((a, b) => a + b.valueRp, 0)
  const values = ORDER.map((o) => batches.filter((b) => b.status === o.status).reduce((a, b) => a + b.valueRp, 0))
  const parts = ORDER.map((o, i) => ({
    ...o, value: values[i], start: values.slice(0, i).reduce((a, v) => a + v, 0),
  }))
  if (total === 0) return <p className="mt-5 text-[13px] text-neutral-500">Belum ada stok di gudang ini.</p>
  const summary = `Komposisi nilai stok ${formatRupiah(total)}: ` + parts.map((p) => `${p.label} ${formatPct(p.value / total)}`).join(', ')
  return (
    <figure className="m-0 mt-6">
      <figcaption className="mb-2 flex items-baseline justify-between text-[12px] text-neutral-500">
        <span>Komposisi nilai stok</span>
        <span className="tabular-nums">{formatRupiah(total)}</span>
      </figcaption>
      <svg role="img" aria-label={summary} className="block h-3 w-full overflow-hidden rounded-full">
        {parts.map((p) => (
          <rect key={p.status} x={`${(p.start / total) * 100}%`} y="0" width={`${(p.value / total) * 100}%`} height="12" fill={p.fill} />
        ))}
      </svg>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2">
        {parts.map((p) => (
          <li key={p.status} className="flex items-center justify-between gap-2 text-[12px]">
            <span className="flex items-center gap-1.5 text-neutral-600"><span aria-hidden className={`size-2 rounded-full ${p.dot}`} />{p.label}</span>
            <span className="whitespace-nowrap font-medium text-ink tabular-nums">{formatRupiah(p.value)}</span>
          </li>
        ))}
      </ul>
    </figure>
  )
}
