import type { ReactNode } from 'react'

/** Judul panel: 16/500, huruf kalimat, tanpa hiasan. Penjelasan "?" dan petunjuk satu baris dipasang di sampingnya. */
export function CardTitle({ id, children, as: Tag = 'h2', className = '' }: {
  id?: string; children: ReactNode; as?: 'h2' | 'h3'; className?: string
}) {
  return (
    <Tag id={id} className={`text-[16px] leading-6 font-medium text-ink ${className}`}>
      {children}
    </Tag>
  )
}

/** Baris judul panel: judul + tombol "?" (opsional) + isi kanan (opsional), lalu petunjuk satu baris. */
export function PanelHead({ title, titleId, plain, info, hint, right, as = 'h2' }: {
  title: ReactNode; titleId?: string; plain?: string; info?: ReactNode; hint?: ReactNode; right?: ReactNode; as?: 'h2' | 'h3'
}) {
  return (
    <div>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          <CardTitle id={titleId} as={as}>{title}</CardTitle>
          {info}
          {plain ? <PlainTerm text={plain} /> : null}
        </div>
        {right}
      </div>
      {hint ? <p className="mt-1 text-[13px] leading-5 text-ink-2">{hint}</p> : null}
    </div>
  )
}

/** Padanan awam di samping judul (mis. "(lama perjalanan truk)"); di luar heading agar nama aksesibelnya tetap. */
export function PlainTerm({ text, className = '' }: { text: string; className?: string }) {
  return <span data-plain className={`text-[14px] leading-6 text-ink-2 ${className}`}>({text})</span>
}
