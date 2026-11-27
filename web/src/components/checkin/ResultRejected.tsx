import { SLOT_WINDOWS } from '@/lib/domain/constants'
import { formatTanggal } from '@/lib/domain/dates'
import type { Alternative, WaInfo } from './types'
import { WaBubble } from './WaBubble'
import { CardTitle } from '@/components/ui/CardTitle'
import { Chevron, btnSecondary } from './ui'

export function ResultRejected({
  warehouseName, date, alternatives, wa, onPick, onBack,
}: {
  warehouseName: string
  date: string
  alternatives: Alternative[]
  wa: WaInfo
  onPick: (a: Alternative) => void
  onBack: () => void
}) {
  return (
    <div className="flex flex-col gap-3">
      <section aria-labelledby="hasil-title" className="rounded-panel bg-card p-5 ring-1 ring-inset ring-merah/35">
                <h2 id="hasil-title" className="flex items-center gap-2 text-[13px] font-semibold tracking-[0.08em] text-merah">
          <span aria-hidden className="size-2 rounded-full bg-merah" />
          DITOLAK · KUOTA PENUH (2/2)
        </h2>
        <p className="mt-5 text-[22px] leading-tight font-light tracking-[-0.01em] text-ink">
          Gudang {warehouseName} sudah penuh untuk {formatTanggal(date)}.
        </p>
        <p className="mt-3 text-[15px] leading-snug text-neutral-600">
          Pendaftaran belum disimpan. Truk tidak boleh menginap atau menunggu di area gudang.
        </p>
      </section>

      <section aria-labelledby="alt-title" className="rounded-panel bg-card p-5">
        <CardTitle id="alt-title">Slot yang masih kosong</CardTitle>
        {alternatives.length === 0 ? (
          <p className="mt-3 text-[15px] text-neutral-600">
            Belum ada slot kosong dalam 3 hari ke depan. Hubungi admin logistik.
          </p>
        ) : (
          <>
            <p className="mt-1.5 text-[14px] text-neutral-500">Ketuk salah satu untuk mengisi ulang formulir.</p>
            <ul aria-label="Slot yang masih kosong" className="mt-3 flex flex-col gap-2">
              {alternatives.map((a) => (
                <li key={`${a.warehouseCode}-${a.date}-${a.slot}`}>
                  <button
                    type="button" onClick={() => onPick(a)}
                    className="flex min-h-[64px] w-full items-center gap-3 rounded-2xl bg-card-muted px-4 py-3 text-left transition-colors hover:bg-[#EFEFF1] active:bg-[#EBEBED] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-medium text-ink tabular-nums">{formatTanggal(a.date)}</span>
                      <span className="mt-0.5 block text-[14px] text-neutral-600 tabular-nums">
                        Gudang {a.warehouseName} · {SLOT_WINDOWS[a.slot]}
                      </span>
                      {a.kind === 'cadangan' && (
                        <span className="mt-2 inline-block rounded-full bg-card px-2.5 py-1 text-[12px] text-neutral-500 ring-1 ring-black/[0.08]">
                          perlu konfirmasi admin logistik
                        </span>
                      )}
                    </span>
                    <Chevron className="text-neutral-400" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <WaBubble wa={wa} />

      <div className="mt-2">
        <button type="button" onClick={onBack} className={btnSecondary}>Kembali ke formulir</button>
      </div>
    </div>
  )
}
