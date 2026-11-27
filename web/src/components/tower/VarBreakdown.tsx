import { formatRupiah } from '@/lib/format'
import type { TowerData } from '@/lib/queries/tower'

const atRisk = (s: string) => s === 'merah' || s === 'hitam'

/** VaR per gudang (semua gudang) atau per zona (satu gudang): batang tinta tipis bersudut, urut terbesar. */
export function VarBreakdown({ fefo }: { fefo: TowerData['fefo'] }) {
  const rows = (fefo.length > 1
    ? fefo.map((w) => ({ key: w.code, label: w.name, value: w.batches.filter((b) => atRisk(b.status)).reduce((a, b) => a + b.valueRp, 0) }))
    : (['chilled', 'frozen'] as const).map((z) => ({
      key: z, label: z === 'chilled' ? 'Chilled (2–8 °C)' : 'Frozen (≤ −18 °C)',
      value: (fefo[0]?.batches ?? []).filter((b) => b.zone === z && atRisk(b.status)).reduce((a, b) => a + b.valueRp, 0),
    }))).sort((a, b) => b.value - a.value)
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <div className="mt-5">
      <p className="mb-2 text-[12px] leading-4 text-muted">{fefo.length > 1 ? 'Terancam rugi per gudang' : 'Terancam rugi per zona'}</p>
      <ul className="flex flex-col gap-2">
        {rows.map((r) => (
          <li key={r.key} className="grid grid-cols-[minmax(5.25rem,auto)_minmax(0,1fr)_auto] items-center gap-2.5 text-[13px]">
            <span className="truncate text-ink-2">{r.label}</span>
            <span aria-hidden className="h-1.5 w-full bg-raised">
              <span className="block h-full bg-ink" style={{ width: `${Math.max((r.value / max) * 100, r.value ? 3 : 0)}%` }} />
            </span>
            <span className="text-right whitespace-nowrap text-ink tabular-nums">{formatRupiah(r.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
