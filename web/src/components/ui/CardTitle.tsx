import type { ReactNode } from 'react'

/** Judul kartu: kotak lime 12px + teks. */
export function CardTitle({ id, children, as: Tag = 'h2', className = '' }: {
  id?: string; children: ReactNode; as?: 'h2' | 'h3'; className?: string
}) {
  return (
    <Tag id={id} className={`flex items-center gap-2.5 text-[15px] font-medium text-ink ${className}`}>
      <span aria-hidden className="size-3 shrink-0 rounded-[3px] bg-lime" />
      {children}
    </Tag>
  )
}
