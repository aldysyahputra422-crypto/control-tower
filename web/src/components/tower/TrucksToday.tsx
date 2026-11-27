import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { PanelHead } from '@/components/ui/CardTitle'
import { InfoPopover } from '@/components/ui/InfoPopover'
import type { TowerData } from '@/lib/queries/tower'

type Row = TowerData['trucksToday'][number]

/** Kuota truk hari ini per gudang (2/hari): satu baris bergaris per slot, "Penuh 2/2" sebagai teks. */
export function TrucksToday({ rows, selected }: { rows: Row[]; selected: string }) {
  const used = rows.reduce((a, r) => a + r.used, 0)
  const cap = rows.reduce((a, r) => a + r.capacity, 0)
  return (
    <Card aria-labelledby="truk-title" className="flex flex-col">
      <PanelHead
        title="Truk hari ini"
        titleId="truk-title"
        info={(
          <InfoPopover label="Penjelasan: Truk hari ini" title="Kuota truk per gudang" align="end">
            <p>Tiap gudang menerima paling banyak 2 truk pemasok per hari: slot pagi 08.00–11.00 dan slot siang 13.00–16.00.</p>
            <p>Truk ke-3 ditolak portal sopir dan diberi tanggal lain, supaya tidak datang lalu menunggu semalam (demurrage).</p>
          </InfoPopover>
        )}
        hint="Kuota 2 truk per gudang per hari."
        right={<span className="pt-0.5 text-[13px] whitespace-nowrap text-muted tabular-nums">{used}/{cap} slot terisi</span>}
      />
      <ul className="mt-4 flex flex-col divide-y divide-hairline">
        {rows.map((r) => {
          const full = r.used >= r.capacity
          const dim = selected !== 'ALL' && selected !== r.code
          return (
            <li key={r.code} data-testid={`truk-${r.code}`} className={`py-3 first:pt-0 last:pb-0 ${dim ? 'opacity-45' : ''}`}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[14px] font-medium text-ink">{r.name}</span>
                <span className="text-[13px] tabular-nums">
                  {full ? <span className="font-medium text-ink">Penuh </span> : <span className="text-ink-2">Sisa {r.capacity - r.used} · </span>}
                  <span className={full ? 'text-ink' : 'text-ink-2'}>{r.used}/{r.capacity}</span>
                </span>
              </div>
              <ul className="mt-2 flex flex-col gap-1">
                {r.slots.map((s) => (
                  <li
                    key={s.slot}
                    className="flex h-8 min-w-0 items-center gap-2 rounded-control px-2.5 text-[12px] tabular-nums ring-1 ring-hairline ring-inset"
                  >
                    <span className="text-muted">{s.window}</span>
                    <span aria-hidden className="text-muted">·</span>
                    {s.plate ? <span className="truncate font-medium text-ink">{s.plate}</span> : <span className="text-muted">kosong</span>}
                  </li>
                ))}
              </ul>
            </li>
          )
        })}
      </ul>
      <Link
        href="/checkin"
        className="mt-4 inline-flex h-9 items-center justify-between rounded-control px-3 text-[13px] font-medium text-ink ring-1 ring-hairline-strong ring-inset transition-colors hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        Buka portal sopir
        <ArrowUpRight aria-hidden size={16} strokeWidth={1.5} />
      </Link>
    </Card>
  )
}
