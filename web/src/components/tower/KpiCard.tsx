import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { PanelHead } from '@/components/ui/CardTitle'
import type { ChangeBadge } from '@/lib/change'

type Props = {
  title: string
  /** Satu kalimat penjelasan istilah, langsung di bawah judul. */
  explain: string
  /** Tombol "?" dengan penjelasan lengkap. */
  info?: ReactNode
  value: ReactNode
  change?: ChangeBadge | null
  /** Pengganti perubahan bila tidak ada pembanding (mis. jumlah batch). */
  aside?: ReactNode
  headerRight?: ReactNode
  children?: ReactNode
  className?: string
  id?: string
}

/** Kartu KPI: judul + "?" + petunjuk satu baris, angka kunci 28/500, perubahan sebagai teks tenang. */
export function KpiCard({ title, explain, info, value, change, aside, headerRight, children, className = '', id }: Props) {
  const titleId = id ? `${id}-title` : undefined
  return (
    <Card aria-labelledby={titleId} className={`flex flex-col ${className}`} id={id}>
      <PanelHead title={title} titleId={titleId} info={info} hint={explain} right={headerRight} />
      <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        {value}
        {change ? <Badge change={change} label={`${title} dibanding periode sebelumnya`} /> : aside}
      </div>
      {children}
    </Card>
  )
}

/** Sub-statistik kecil di dalam kartu (mis. Akurasi, Rusak/Retur), dipisah garis tipis, bukan kartu bersarang. */
export function KpiStat({ label, value, change, explain, testId }: {
  label: string; value: string; change?: ChangeBadge | null; explain: string; testId?: string
}) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="text-[13px] text-ink-2">{label}</span>
      <p data-testid={testId} className="mt-1 text-[20px] leading-7 font-medium text-ink tabular-nums">{value}</p>
      {change ? <span className="mt-0.5"><Badge change={change} label={`${label} dibanding periode sebelumnya`} against="" /></span> : null}
      <p className="mt-1 text-[12px] leading-4 text-muted">{explain}</p>
    </div>
  )
}
