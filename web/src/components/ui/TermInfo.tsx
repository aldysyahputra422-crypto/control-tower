import type { ReactNode } from 'react'
import { InfoPopover } from '@/components/ui/InfoPopover'
import { TERMS, type TermKey } from '@/lib/tower-view'

/** Tombol "?" untuk satu istilah dari kosakata bersama (`TERMS` di tower-view). Nama tombol: "Penjelasan: <label>". */
export function TermInfo({ term, align, children, className }: {
  term: TermKey; align?: 'start' | 'end'; children?: ReactNode; className?: string
}) {
  const t = TERMS[term]
  return (
    <InfoPopover label={`Penjelasan: ${t.label}`} title={t.title} align={align} className={className}>
      {t.body.map((p) => <p key={p}>{p}</p>)}
      {children}
    </InfoPopover>
  )
}
