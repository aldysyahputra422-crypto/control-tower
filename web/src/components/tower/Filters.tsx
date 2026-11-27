import Link from 'next/link'
import { CalendarDays } from 'lucide-react'
import { formatTanggal } from '@/lib/domain/dates'
import { RANGE_OPTIONS, towerHref, type TowerFilters } from '@/lib/queries/filters'
import { WarehouseSelect } from './WarehouseSelect'

/** Filter gudang + rentang (lewat URL) dan tanggal data. Segmen terpilih = lime (satu-satunya lime pada kontrol). */
export function Filters({ filters, warehouses, today }: {
  filters: TowerFilters; warehouses: { code: string; name: string }[]; today: string
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <WarehouseSelect value={filters.warehouse} rangeDays={filters.rangeDays} options={warehouses} />
      <nav aria-label="Rentang tanggal" className="inline-flex h-9 items-center gap-0.5 rounded-control bg-card p-0.5 ring-1 ring-hairline-strong ring-inset">
        {RANGE_OPTIONS.map((r) => {
          const active = r === filters.rangeDays
          return (
            <Link
              key={r}
              href={towerHref({ ...filters, rangeDays: r })}
              scroll={false}
              aria-current={active ? 'true' : undefined}
              className={`inline-flex h-8 items-center rounded-[6px] px-3 text-[13px] tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                active ? 'bg-lime font-medium text-ink' : 'text-ink-2 hover:bg-raised hover:text-ink'
              }`}
            >
              {r} hari
            </Link>
          )
        })}
      </nav>
      <p className="inline-flex items-center gap-1.5 text-[13px] text-ink-2">
        <CalendarDays aria-hidden size={16} strokeWidth={1.5} className="text-muted" />
        Data per <time dateTime={today} className="text-ink tabular-nums">{formatTanggal(today)}</time>
      </p>
    </div>
  )
}
