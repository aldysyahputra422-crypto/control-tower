'use client'

import { useEffect, useRef } from 'react'
import type { FefoStatus } from '@/lib/domain/fefo'
import { formatTanggal } from '@/lib/domain/dates'
import { formatRupiah } from '@/lib/format'
import { FEFO_META, ZONE_LABEL, batchRemaining, batchWord, zoneTarget, type ZoneName } from '@/lib/tower-view'
import { BOX_TONE, StatusShape } from './StatusShape'

export type DetailBatch = {
  id: string; skuCode: string; skuName: string; zone: ZoneName; qtyCartons: number; unitCostRp: number
  expiry: string; daysLeft: number; damaged: boolean; status: FefoStatus; valueRp: number; warehouseName: string
}

const ADVICE: Record<FefoStatus, string> = {
  hijau: 'Umur simpan masih panjang. Kirim seperti biasa.',
  kuning: 'Keluarkan batch ini lebih dulu daripada batch yang kedaluwarsanya lebih lama (prinsip FEFO).',
  merah: 'Segera jual cepat (clearance) atau pindahkan ke gudang yang lebih cepat menjual produk ini.',
  hitam: 'Jangan dikirim ke pelanggan. Pisahkan di area karantina lalu proses retur atau pemusnahan.',
}

/** Detail satu batch FEFO sebagai dialog modal (Esc / tombol Tutup / klik latar menutup). */
export function BatchDetail({ batch, onClose }: { batch: DetailBatch | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (batch && !d.open) d.showModal()
    if (!batch && d.open) d.close()
  }, [batch])

  const b = batch
  const meta = b ? FEFO_META[b.status] : null
  const sisa = b ? (b.damaged ? 'Rusak' : b.daysLeft > 0 ? `${b.daysLeft} hari` : batchRemaining(b).replace('sisa ', '')) : ''

  return (
    <dialog
      ref={ref}
      aria-labelledby="batch-detail-title"
      onClose={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) ref.current?.close() }}
      className="m-auto w-[min(460px,calc(100vw-32px))] rounded-[24px] bg-card p-0 text-ink backdrop:bg-black/35 max-sm:mb-0 max-sm:rounded-b-none"
    >
      {b && meta ? (
        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <span className={`inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-[12px] font-medium ring-1 ring-inset ${BOX_TONE[b.status].box}`}>
              <StatusShape status={b.status} className={`size-2 ${BOX_TONE[b.status].shape}`} />
              {batchWord(b)}
            </span>
            <button
              type="button"
              onClick={() => ref.current?.close()}
              className="-mt-1 -mr-1 inline-flex h-9 items-center rounded-full px-3 text-[13px] font-medium text-neutral-600 ring-1 ring-black/10 ring-inset hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              Tutup
            </button>
          </div>
          <h2 id="batch-detail-title" className="mt-4 text-[22px] leading-tight font-medium tracking-[-0.01em]">{b.skuName}</h2>
          <p className="mt-1 text-[13px] text-neutral-500">
            Batch <span className="text-ink tabular-nums">{b.id}</span> · SKU {b.skuCode} · Gudang {b.warehouseName}
          </p>

          <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-4 border-t border-black/[0.07] pt-5 text-[14px]">
            <div>
              <dt className="text-[12px] text-neutral-500">Jumlah</dt>
              <dd className="mt-0.5 tabular-nums">{b.qtyCartons} karton</dd>
            </div>
            <div>
              <dt className="text-[12px] text-neutral-500">Zona</dt>
              <dd className="mt-0.5">{ZONE_LABEL[b.zone]} <span className="text-neutral-500">({zoneTarget(b.zone).replace('target ', '')})</span></dd>
            </div>
            <div>
              <dt className="text-[12px] text-neutral-500">Kedaluwarsa</dt>
              <dd className="mt-0.5 tabular-nums">{formatTanggal(b.expiry)}</dd>
            </div>
            <div>
              <dt className="text-[12px] text-neutral-500">Sisa umur</dt>
              <dd className="mt-0.5 tabular-nums">{sisa}</dd>
            </div>
            <div>
              <dt className="text-[12px] text-neutral-500">Harga pokok</dt>
              <dd className="mt-0.5 tabular-nums">{formatRupiah(b.unitCostRp)}/karton</dd>
            </div>
            <div>
              <dt className="text-[12px] text-neutral-500">Nilai stok</dt>
              <dd className="mt-0.5 text-[18px] font-medium tabular-nums">{formatRupiah(b.valueRp)}</dd>
            </div>
          </dl>

          <div className="mt-5 rounded-[16px] bg-card-soft p-4">
            <p className="text-[12px] text-neutral-500">Tindakan · {meta.rule}</p>
            <p className="mt-0.5 text-[14px] font-medium">{meta.action}</p>
            <p className="mt-1 text-[13px] leading-snug text-neutral-600">{ADVICE[b.status]}</p>
          </div>
        </div>
      ) : null}
    </dialog>
  )
}
