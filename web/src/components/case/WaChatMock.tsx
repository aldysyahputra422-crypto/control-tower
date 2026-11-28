import { LIVE_URL, WHATSAPP } from '@/lib/case-study-copy'
import { SLOT_WINDOWS } from '@/lib/domain/constants'
import { formatTanggal } from '@/lib/domain/dates'
import { gatePass } from '@/lib/domain/gatepass'
import { waAccepted, waAlternative, waRejected } from '@/lib/domain/templates'

/**
 * Contoh tetap untuk gambar chat. Teksnya dirangkai oleh fungsi yang sama dengan yang dipakai portal
 * saat mengirim WhatsApp ke sopir (`waAccepted` / `waRejected`), jadi gambar tidak bisa menyimpang dari pesan nyata.
 */
const DATE = '2026-12-02'
const SAMPLE = {
  diterima: {
    driver: 'Pak Slamet',
    time: '07.42',
    code: gatePass('SDA', DATE, 1),
    text: waAccepted({
      nama: 'Slamet', plat: 'L 8217 UA', gudang: 'Sidoarjo', tanggal: formatTanggal(DATE),
      jam: SLOT_WINDOWS[1], kode: gatePass('SDA', DATE, 1),
    }),
  },
  ditolak: {
    driver: 'Pak Joko',
    time: '07.55',
    code: null,
    text: waRejected({
      nama: 'Joko', gudang: 'Kejayan', tanggal: formatTanggal(DATE),
      alternatif: [
        waAlternative({ tanggal: formatTanggal('2026-12-03'), gudang: 'Kejayan', jam: SLOT_WINDOWS[1] }),
        waAlternative({ tanggal: formatTanggal(DATE), gudang: 'Mojokerto', jam: SLOT_WINDOWS[2] }),
      ],
      link: `${LIVE_URL}/checkin`,
    }),
  },
} as const

export type WaVariant = keyof typeof SAMPLE

/** Centang dua (dibaca), seperti di WhatsApp. Hiasan saja. */
function Ticks() {
  return (
    <svg aria-hidden viewBox="0 0 18 11" className="h-[11px] w-[16px] text-[#2f8fc4]">
      <path d="M1 6l3 3 6-7M7 8l1 1 6-7" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** Gambar statis satu percakapan WhatsApp gudang → sopir (gelembung, jam, centang). */
export function WaChatMock({ variant }: { variant: WaVariant }) {
  const s = SAMPLE[variant]
  const caption = variant === 'diterima' ? WHATSAPP.accepted : WHATSAPP.rejected
  const summary = variant === 'diterima'
    ? `Contoh WhatsApp ke ${s.driver}: pendaftaran diterima, Gudang Sidoarjo, ${formatTanggal(DATE)} jam ${SLOT_WINDOWS[1]}, Gate Pass ${s.code}.`
    : `Contoh WhatsApp ke ${s.driver}: kuota Gudang Kejayan ${formatTanggal(DATE)} penuh, ditawari 2 slot pengganti.`
  return (
    <figure data-testid={`wa-${variant}`} className="flex min-w-0 flex-col">
      <figcaption className="mb-2 text-[14px] leading-5 font-medium text-ink">{caption}</figcaption>
      <div role="img" aria-label={summary} data-wa-message className="overflow-hidden rounded-card shadow-[inset_0_0_0_1px_var(--color-hairline)]">
        <div className="flex items-center gap-2.5 bg-[#f0f2f5] px-3 py-2">
          <span aria-hidden className="grid size-8 place-items-center rounded-full bg-[#c7cdd3] text-[13px] font-medium text-ink">
            {s.driver.split(' ')[1][0]}
          </span>
          <span className="min-w-0">
            <span className="block text-[14px] leading-5 font-medium text-ink">{s.driver}</span>
            <span className="block text-[12px] leading-4 text-ink-2">sopir pemasok</span>
          </span>
        </div>
        <div className="bg-[#efeae2] px-3 py-4">
          <p className="mx-auto mb-3 w-max rounded-[6px] bg-white/90 px-2 py-0.5 text-[12px] leading-4 text-ink-2">Hari ini</p>
          <div className="ml-auto max-w-[92%] rounded-[8px] rounded-tr-[2px] bg-[#d9fdd3] px-2.5 pt-1.5 pb-1 shadow-[0_1px_0_rgb(0_0_0/0.08)]">
            <p className="text-[13px] leading-5 break-words whitespace-pre-line text-[#111b21]">{s.text}</p>
            <p className="mt-0.5 flex items-center justify-end gap-1 text-[12px] leading-4 text-[#4a5a63] tabular-nums">
              {s.time}<Ticks />
            </p>
          </div>
        </div>
      </div>
    </figure>
  )
}
