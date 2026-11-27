import { FEFO_META, FEFO_ORDER } from '@/lib/tower-view'
import { BOX_TONE, StatusShape } from './StatusShape'

const ORDER = [...FEFO_ORDER].reverse() // Aman → Expired, seperti urutan umur simpan

/** Legenda FEFO yang selalu terlihat: warna + bentuk + kata + aturan + tindakan. */
export function Legend() {
  return (
    <ul aria-label="Legenda status batch" className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
      {ORDER.map((s) => {
        const m = FEFO_META[s]
        return (
          <li key={s} className="flex items-center gap-3 rounded-[16px] bg-card px-3 py-2.5">
            <span aria-hidden className={`grid h-7 w-9 shrink-0 place-items-center rounded-[7px] ring-1 ring-inset ${BOX_TONE[s].box}`}>
              <StatusShape status={s} className={`size-2.5 ${BOX_TONE[s].shape}`} />
            </span>
            <span className="min-w-0 text-[13px] leading-tight">
              <span className="font-medium text-ink">{m.word.replace('/', ' / ')}</span>
              <span className="text-neutral-500 tabular-nums"> · {m.rule}</span>
              <span className="mt-0.5 block text-neutral-600">{m.action}</span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}
