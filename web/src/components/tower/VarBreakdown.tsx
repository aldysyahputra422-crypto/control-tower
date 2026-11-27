import { formatRupiah } from '@/lib/format'
import type { TowerData } from '@/lib/queries/tower'

const atRisk = (s: string) => s === 'merah' || s === 'hitam'

/** VaR per gudang (semua gudang) atau per zona (satu gudang): batang tinta tipis. */
export function VarBreakdown({ fefo }: { fefo: TowerData['fefo'] }) {
  const rows = fefo.length > 1
    ? fefo.map((w) => ({ key: w.code, label: w.name, value: w.batches.filter((b) => atRisk(b.status)).reduce((a, b) => a + b.valueRp, 0) }))
    : (['chilled', 'frozen'] as const).map((z) => ({
      key: z, label: z === 'chilled' ? 'Chilled 2–8 °C' : 'Frozen ≤ −18 °C',
      value: (fefo[0]?.batches ?? []).filter((b) => b.zone === z && atRisk(b.status)).reduce((a, b) => a + b.valueRp, 0),
    }))
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <div className="mt-6">
      <p className="mb-2.5 text-[12px] text-neutral-500">{fefo.length > 1 ? 'Value at Risk per gudang' : 'Value at Risk per zona'}</p>
      <ul className="flex flex-col gap-2.5">
        {rows.map((r) => (
          <li key={r.key} className="grid grid-cols-[5.5rem_minmax(0,1fr)_auto] items-center gap-2.5 text-[12px]">
            <span className="truncate text-neutral-600">{r.label}</span>
            <svg aria-hidden className="h-1.5 w-full">
              <rect width="100%" height="6" rx="3" fill="#E6E6EA" />
              <rect width={`${Math.max((r.value / max) * 100, r.value ? 4 : 0)}%`} height="6" rx="3" fill="#1C1C1E" />
            </svg>
            <span className="whitespace-nowrap font-medium text-ink tabular-nums">{formatRupiah(r.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
