'use client'

import { useMemo, useRef, useState, type ReactNode } from 'react'
import { BatchDetail, type DetailBatch } from './BatchDetail'

/**
 * Satu pembungkus klien untuk seluruh matriks: kotak-kotak tetap dirender server,
 * klik ditangkap lewat delegasi `[data-batch]` lalu membuka BatchDetail.
 */
export function FefoInteractive({ batches, children }: { batches: DetailBatch[]; children: ReactNode }) {
  const byId = useMemo(() => new Map(batches.map((b) => [b.id, b])), [batches])
  const [selected, setSelected] = useState<DetailBatch | null>(null)
  const opener = useRef<HTMLElement | null>(null)

  return (
    <div
      onClick={(e) => {
        const el = (e.target as HTMLElement).closest<HTMLElement>('[data-batch]')
        const b = el ? byId.get(el.dataset.batch!) : undefined
        if (!el || !b) return
        opener.current = el
        setSelected(b)
      }}
    >
      {children}
      <BatchDetail
        batch={selected}
        onClose={() => {
          setSelected(null)
          opener.current?.focus()
        }}
      />
    </div>
  )
}
