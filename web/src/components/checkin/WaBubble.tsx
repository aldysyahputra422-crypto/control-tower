import type { WaInfo } from './types'
import { CardTitle } from '@/components/ui/CardTitle'

const STATUS: Record<WaInfo['status'], { label: string; dot: string }> = {
  terkirim: { label: 'Terkirim ke WhatsApp', dot: 'bg-hijau' },
  pratinjau: { label: 'Pratinjau (WhatsApp tidak tersambung di demo)', dot: 'bg-neutral-400' },
  gagal: { label: 'Gagal terkirim', dot: 'bg-merah' },
}

function jamSekarang() {
  return new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hour12: false })
    .format(new Date()).replace(':', '.')
}

/** Pratinjau pesan WhatsApp untuk sopir, dengan label status kirim. */
export function WaBubble({ wa, to }: { wa: WaInfo; to?: string }) {
  const s = STATUS[wa.status]
  return (
    <section aria-labelledby="wa-title" className="rounded-panel bg-card p-5">
      <div className="flex items-baseline justify-between gap-3">
        <CardTitle id="wa-title">Pesan WhatsApp</CardTitle>
        {to && <span className="text-[13px] text-neutral-500 tabular-nums">ke {to}</span>}
      </div>
      <div className="mt-4 rounded-[18px] bg-[#ECEDEF] p-3">
        <div
          data-testid="wa-bubble"
          className="relative max-w-[92%] rounded-[14px] rounded-tl-[4px] bg-[color-mix(in_srgb,var(--color-hijau)_16%,white)] px-3.5 pb-5 pt-2.5 text-[15px] leading-[1.45] text-ink whitespace-pre-line break-words"
        >
          {wa.text}
          <span aria-hidden className="absolute bottom-1.5 right-3 text-[11px] text-neutral-500 tabular-nums">{jamSekarang()}</span>
        </div>
      </div>
      <p className="mt-3 flex items-center gap-2 text-[13px] text-neutral-600" role="status">
        <span aria-hidden className={`size-2 rounded-full ${s.dot}`} />
        {s.label}
      </p>
    </section>
  )
}
