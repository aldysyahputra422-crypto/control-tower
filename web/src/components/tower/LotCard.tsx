import { Card } from '@/components/ui/Card'
import { PanelHead } from '@/components/ui/CardTitle'
import { TermInfo } from '@/components/ui/TermInfo'
import type { LotSearchResult } from '@/lib/lots/view'
import { LotTrace } from './LotTrace'

/** Kartu "Lacak & tahan lot". `initial` terisi bila halaman dibuka dengan ?lot= (tautan / tangkapan layar). */
export function LotCard({ initial, initialQuery, today, className = '' }: {
  initial: LotSearchResult | null; initialQuery: string; today: string; className?: string
}) {
  return (
    <Card id="lot" aria-labelledby="lot-title" className={`flex min-w-0 flex-col scroll-mt-4 ${className}`}>
      <PanelHead
        title="Lacak & tahan lot"
        titleId="lot-title"
        info={<TermInfo term="lot" />}
        hint="Cari nomor batch, kode lot, atau nama SKU. Bila ada keluhan mutu, tahan lotnya: semua batch lot itu berhenti dikirim di semua gudang."
      />
      <LotTrace initial={initial} initialQuery={initialQuery} today={today} />
    </Card>
  )
}
