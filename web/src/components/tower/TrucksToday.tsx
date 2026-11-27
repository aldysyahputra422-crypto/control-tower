import Link from 'next/link'
import { Card } from '@/components/ui/Card'
import { CardTitle } from '@/components/ui/CardTitle'
import type { TowerData } from '@/lib/queries/tower'

type Row = TowerData['trucksToday'][number]

/** Kuota truk hari ini per gudang (2/hari), slot 08.00 & 13.00. */
export function TrucksToday({ rows, selected }: { rows: Row[]; selected: string }) {
  const used = rows.reduce((a, r) => a + r.used, 0)
  const cap = rows.reduce((a, r) => a + r.capacity, 0)
  return (
    <Card tone="soft" aria-labelledby="truk-title" className="flex flex-col">
      <div className="flex items-center justify-between gap-3">
        <CardTitle id="truk-title">Truk Hari Ini</CardTitle>
        <span className="text-[13px] text-neutral-500 tabular-nums">{used}/{cap} slot</span>
      </div>
      <ul className="mt-4 flex flex-col divide-y divide-black/[0.06]">
        {rows.map((r) => {
          const full = r.used >= r.capacity
          const dim = selected !== 'ALL' && selected !== r.code
          return (
            <li key={r.code} data-testid={`truk-${r.code}`} className={`py-2.5 first:pt-0 last:pb-0 ${dim ? 'opacity-45' : ''}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14px] font-medium text-ink">{r.name}</span>
                <span className="inline-flex items-center gap-1.5 text-[14px] tabular-nums text-ink">
                  {full ? <span aria-hidden className="size-2 rounded-full bg-merah" /> : null}
                  {r.used}/{r.capacity}
                  {full ? <span className="sr-only">penuh</span> : null}
                </span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {r.slots.map((s) => (
                  <span
                    key={s.slot}
                    className={`flex h-8 min-w-0 items-center gap-1.5 rounded-full px-2.5 text-[12px] tabular-nums ${
                      s.plate ? 'bg-ink text-white' : 'text-neutral-500 ring-1 ring-black/10 ring-inset'
                    }`}
                  >
                    <span className={s.plate ? 'text-white/60' : ''}>{s.window.slice(0, 5)}</span>
                    <span className="truncate">{s.plate ?? 'kosong'}</span>
                  </span>
                ))}
              </div>
            </li>
          )
        })}
      </ul>
      <Link
        href="/checkin"
        className="mt-4 inline-flex h-10 items-center justify-between rounded-full bg-card px-4 text-[13px] font-medium text-ink ring-1 ring-black/[0.06] ring-inset hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        Buka portal sopir
        <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 11 11 5M6 5h5v5" />
        </svg>
      </Link>
    </Card>
  )
}
