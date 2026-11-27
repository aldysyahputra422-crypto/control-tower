import Link from 'next/link'
import { icons } from '@/components/ui/icons'
import { Pill } from '@/components/ui/Pill'
import { formatTanggal } from '@/lib/domain/dates'
import { RANGE_OPTIONS, towerHref, type TowerFilters } from '@/lib/queries/filters'
import { WarehouseSelect } from './WarehouseSelect'

/** Filter gudang + rentang (lewat URL) dan kapsul tanggal hari ini. */
export function Filters({ filters, warehouses, today }: {
  filters: TowerFilters; warehouses: { code: string; name: string }[]; today: string
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <WarehouseSelect value={filters.warehouse} rangeDays={filters.rangeDays} options={warehouses} />
      <nav aria-label="Rentang tanggal" className="inline-flex h-11 items-center gap-1 rounded-full bg-card p-1 ring-1 ring-black/[0.06] ring-inset">
        {RANGE_OPTIONS.map((r) => {
          const active = r === filters.rangeDays
          return (
            <Link
              key={r}
              href={towerHref({ ...filters, rangeDays: r })}
              scroll={false}
              aria-current={active ? 'true' : undefined}
              className={`inline-flex h-9 items-center rounded-full px-3.5 text-[14px] tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                active ? 'bg-ink font-medium text-white' : 'text-neutral-600 hover:bg-card-soft hover:text-ink'
              }`}
            >
              {r} hari
            </Link>
          )
        })}
      </nav>
      <Pill icon={icons.calendar}>
        <time dateTime={today} className="tabular-nums">{formatTanggal(today)}</time>
      </Pill>
    </div>
  )
}
