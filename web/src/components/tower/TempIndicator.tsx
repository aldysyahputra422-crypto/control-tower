import { icons } from '@/components/ui/icons'
import type { TowerData } from '@/lib/queries/tower'
import { TEMP_WORD, ZONE_LABEL, formatCelsius, zoneTarget } from '@/lib/tower-view'

type Zone = TowerData['fefo'][number]['zones'][number]

/** Suhu terkini satu zona: kata status membawa arti, warna hanya pendukung. */
export function TempIndicator({ z }: { z: Zone }) {
  const bad = z.status === 'menyimpang'
  return (
    <div data-testid={`temp-${z.zone}`} className="flex items-start gap-2">
      <span aria-hidden className={`mt-px grid size-6 shrink-0 place-items-center rounded-full ${bad ? 'bg-merah/15 text-merah' : 'bg-card text-neutral-500'}`}>
        {bad ? icons.alert : icons.thermo}
      </span>
      <div className="min-w-0">
        <p className="text-[13px] leading-tight text-ink">
          <span className="text-neutral-600">{ZONE_LABEL[z.zone]}</span>{' '}
          <span className="tabular-nums">{formatCelsius(z.currentC)}</span>{' · '}
          <span className={bad ? 'font-semibold' : 'font-medium'}>{TEMP_WORD[z.status]}</span>
        </p>
        <p className="mt-0.5 text-[12px] leading-snug text-neutral-500">
          {zoneTarget(z.zone)}
          {bad ? <span className="block text-neutral-600">sempat di luar target &gt; 30 menit (24 jam terakhir)</span> : null}
        </p>
      </div>
    </div>
  )
}
