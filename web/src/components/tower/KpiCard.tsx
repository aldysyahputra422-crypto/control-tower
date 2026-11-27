import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { CardTitle } from '@/components/ui/CardTitle'
import type { ChangeBadge } from '@/lib/change'

type Props = {
  title: string
  /** Satu kalimat penjelasan istilah, langsung di bawah angka. */
  explain: string
  value: ReactNode
  change?: ChangeBadge | null
  /** Pengganti badge bila tidak ada pembanding (mis. jumlah batch). */
  aside?: ReactNode
  headerRight?: ReactNode
  children?: ReactNode
  className?: string
  id?: string
}

/** Kartu KPI: judul berkotak lime, angka besar ringan, badge perubahan, penjelasan istilah. */
export function KpiCard({ title, explain, value, change, aside, headerRight, children, className = '', id }: Props) {
  const titleId = id ? `${id}-title` : undefined
  return (
    <Card tone="soft" aria-labelledby={titleId} className={`flex flex-col ${className}`} id={id}>
      <div className="flex items-center justify-between gap-3">
        <CardTitle id={titleId}>{title}</CardTitle>
        {headerRight}
      </div>
      <div className="mt-6 flex flex-wrap items-end gap-x-3 gap-y-2">
        {value}
        <span className="mb-1">{change ? <Badge change={change} label={`${title} dibanding periode sebelumnya`} /> : aside}</span>
      </div>
      <p className="mt-2.5 max-w-[34ch] text-[13px] leading-snug text-neutral-500">{explain}</p>
      {children}
    </Card>
  )
}

/** Sub-statistik kecil di dalam kartu (mis. Akurasi, Rusak/Retur). */
export function KpiStat({ label, value, change, explain, testId }: {
  label: string; value: string; change?: ChangeBadge | null; explain: string; testId?: string
}) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="text-[13px] text-neutral-600">{label}</span>
      <div className="mt-2 flex flex-wrap items-end gap-x-2 gap-y-1.5">
        <p data-testid={testId} className="text-[28px] leading-none font-light tracking-[-0.02em] text-ink tabular-nums">{value}</p>
        {change ? <Badge change={change} label={`${label} dibanding periode sebelumnya`} /> : null}
      </div>
      <p className="mt-2 text-[12px] leading-snug text-neutral-500">{explain}</p>
    </div>
  )
}
