'use client'

import { ChevronRight } from 'lucide-react'
import { Stamp } from '@/components/ui/Stamp'
import { formatRupiah } from '@/lib/format'
import { batchWord } from '@/lib/tower-view'
import type { DetailBatch } from './BatchDetail'

/** Satu baris batch berukuran penuh (≥ 44 px): stempel, SKU + kata status, gudang · batch · karton, Rp. */
export function ListRow({ b, onOpen }: { b: DetailBatch; onOpen: (id: string, el: HTMLElement) => void }) {
  return (
    <li>
      <button
        type="button"
        data-open-batch={b.id}
        onClick={(e) => onOpen(b.id, e.currentTarget)}
        className="grid w-full grid-cols-[48px_minmax(0,1fr)_auto_16px] items-center gap-3 rounded-card px-2 py-2 text-left transition-colors hover:bg-raised focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ink"
      >
        <Stamp b={b} />
        <span className="min-w-0">
          <span className="block truncate text-[14px] font-medium text-ink">{b.skuName}<span className="sr-only">, {batchWord(b)}</span></span>
          <span className="block truncate text-[12px] leading-4 text-muted tabular-nums">
            {b.warehouseName} · <span className="font-mono">{b.id}</span> · {b.qtyCartons} karton
          </span>
        </span>
        <span className="text-right text-[14px] font-medium whitespace-nowrap text-ink tabular-nums">{formatRupiah(b.valueRp)}</span>
        <ChevronRight aria-hidden size={16} strokeWidth={1.5} className="text-muted" />
      </button>
    </li>
  )
}

