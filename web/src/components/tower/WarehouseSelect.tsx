'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { ChevronDown, Warehouse } from 'lucide-react'
import { towerHref, type RangeDays, type WarehouseFilter } from '@/lib/queries/filters'

/** Pilihan gudang; mengganti URL (?gudang=) sehingga server merender ulang semua kartu. */
export function WarehouseSelect({ value, rangeDays, options }: {
  value: WarehouseFilter; rangeDays: RangeDays; options: { code: string; name: string }[]
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  return (
    <label className={`relative inline-flex h-9 items-center gap-1.5 rounded-control bg-card pl-2.5 text-[13px] text-ink ring-1 ring-hairline-strong ring-inset transition-colors focus-within:ring-2 focus-within:ring-ink hover:bg-raised ${pending ? 'opacity-60' : ''}`}>
      <Warehouse aria-hidden size={16} strokeWidth={1.5} className="text-muted" />
      <select
        aria-label="Gudang"
        value={value}
        aria-busy={pending}
        onChange={(e) => {
          const warehouse = e.target.value as WarehouseFilter
          start(() => router.push(towerHref({ warehouse, rangeDays }), { scroll: false }))
        }}
        className="h-full cursor-pointer appearance-none bg-transparent pr-8 font-medium outline-none"
      >
        <option value="ALL">Semua gudang</option>
        {options.map((o) => <option key={o.code} value={o.code}>{o.name}</option>)}
      </select>
      <ChevronDown aria-hidden size={16} strokeWidth={1.5} className="pointer-events-none absolute right-2.5 text-muted" />
    </label>
  )
}
