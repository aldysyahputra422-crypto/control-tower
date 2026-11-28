import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { PanelHead } from '@/components/ui/CardTitle'
import type { ChangeBadge } from '@/lib/change'

type Props = {
  title: string
  /** Padanan awam di samping judul, mis. "lama perjalanan truk". */
  plain?: string
  /** Satu kalimat penjelasan istilah, langsung di bawah judul. */
  explain: string
  /** Tombol "?" dengan penjelasan lengkap. */
  info?: ReactNode
  value: ReactNode
  change?: ChangeBadge | null
  /** Pengganti perubahan bila tidak ada pembanding (mis. jumlah batch). */
  aside?: ReactNode
  headerRight?: ReactNode
  /** Pembanding + arah baik-buruk di bawah angka (target, porsi, "lebih rendah lebih baik"). */
  context?: ReactNode
  children?: ReactNode
  className?: string
  id?: string
  /** Sasaran tur (`data-tour`). */
  tour?: string
}

/** Kartu KPI: judul + "?" + petunjuk satu baris, angka kunci 28/500, perubahan sebagai teks tenang. */
export function KpiCard({ title, plain, explain, info, value, change, aside, headerRight, context, children, className = '', id, tour }: Props) {
  const titleId = id ? `${id}-title` : undefined
  return (
    <Card aria-labelledby={titleId} className={`flex flex-col ${className}`} id={id} data-tour={tour}>
      <PanelHead title={title} titleId={titleId} plain={plain} info={info} hint={explain} right={headerRight} />
      <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        {value}
        {change ? <Badge change={change} label={`${title} dibanding periode sebelumnya`} /> : aside}
      </div>
      {context ? <p data-context className="mt-1 text-[13px] leading-5 text-ink-2">{context}</p> : null}
      {children}
    </Card>
  )
}

/** Sub-statistik kecil di dalam kartu (mis. Akurasi, Rusak/Retur), dipisah garis tipis, bukan kartu bersarang. */
export function KpiStat({ label, value, change, explain, context, info, testId }: {
  label: string; value: string; change?: ChangeBadge | null; explain: string
  /** Pembanding bila periode lalu tidak ada, mis. "target ≥ 98,0% · tercapai". */
  context?: { text: string; ok: boolean }; info?: ReactNode; testId?: string
}) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="flex items-center gap-1.5 text-[13px] text-ink-2">{label}{info}</span>
      <p data-testid={testId} className="mt-1 text-[20px] leading-7 font-medium text-ink tabular-nums">{value}</p>
      {change ? <span className="mt-0.5"><Badge change={change} label={`${label} dibanding periode sebelumnya`} against="vs periode lalu" /></span> : null}
      {context ? (
        <p data-context className={`mt-0.5 text-[12px] leading-4 tabular-nums ${context.ok ? 'text-ink-2' : 'font-medium text-ink'}`}>{context.text}</p>
      ) : null}
      <p className="mt-1 text-[12px] leading-4 text-muted">{explain}</p>
    </div>
  )
}
