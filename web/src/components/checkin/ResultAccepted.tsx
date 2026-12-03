import { TermInfo } from '@/components/ui/TermInfo'
import { formatTanggal } from '@/lib/domain/dates'
import type { AcceptedBooking, WaInfo } from './types'
import { WaBubble } from './WaBubble'
import { btnPrimary, btnSecondary } from './ui'

export function ResultAccepted({
  booking, wa, duplicate, plate, onNew, onEdit,
}: {
  booking: AcceptedBooking
  wa: WaInfo
  duplicate: boolean
  plate: string
  onNew: () => void
  onEdit: () => void
}) {
  const rows: [string, string][] = [
    ['Gudang', booking.warehouseName],
    ['Tanggal', formatTanggal(booking.date)],
    ['Jam bongkar', `${booking.slotWindow} WIB`],
    ['Plat nomor', plate],
  ]
  return (
    <div className="flex flex-col gap-3">
      <section aria-labelledby="hasil-title" className="rounded-panel bg-card p-5 ring-1 ring-inset ring-hijau/35">
                <div className="flex items-center justify-between gap-3">
          <h2 id="hasil-title" className="flex items-center gap-2 text-[13px] font-semibold tracking-[0.08em] text-hijau">
            <span aria-hidden className="size-2 rounded-full bg-hijau" />
            DITERIMA
          </h2>
          <span className="text-[13px] text-neutral-500 tabular-nums">Slot {booking.slot} dari 2</span>
        </div>

        <p className="mt-6 flex items-center gap-1.5 text-[13px] text-neutral-500">Kode Gate Pass <TermInfo term="gatePass" className="-my-1" /></p>
        <p data-testid="gate-pass" className="mt-1 text-[34px] leading-none font-light tracking-[-0.02em] text-ink tabular-nums">
          {booking.gatePass}
        </p>
        <p className="mt-3 text-[15px] leading-snug text-neutral-600">Tunjukkan kode ini ke satpam saat masuk. Datang tepat waktu.</p>

        <dl className="mt-6 divide-y divide-black/[0.06] border-t border-black/[0.06]">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-baseline justify-between gap-4 py-3">
              <dt className="text-[14px] text-neutral-500">{k}</dt>
              <dd className="text-right text-[15px] text-ink tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        {duplicate && (
          <p className="mt-3 rounded-2xl bg-card-muted px-4 py-3 text-[14px] text-neutral-600">
            Kode surat jalan ini sudah terdaftar sebelumnya. Ini booking yang sama, tidak dibuat ulang.
          </p>
        )}
      </section>

      <WaBubble wa={wa} to={booking.phoneMasked} />

      <div className="mt-2 flex flex-col gap-3">
        <button type="button" onClick={onNew} className={btnPrimary}>Daftarkan truk lain</button>
        <button type="button" onClick={onEdit} className={btnSecondary}>Lihat isian</button>
      </div>
    </div>
  )
}
