import type { ReactNode } from 'react'

/** Kapsul putih 44px untuk filter & tanggal di bilah atas. */
export function Pill({ children, className = '', icon }: { children: ReactNode; className?: string; icon?: ReactNode }) {
  return (
    <span className={`inline-flex h-11 items-center gap-2 rounded-full bg-card px-4 text-[14px] text-ink ring-1 ring-black/[0.06] ring-inset ${className}`}>
      {icon ? <span aria-hidden className="grid size-7 -ml-2 place-items-center rounded-full bg-card-soft text-neutral-600">{icon}</span> : null}
      {children}
    </span>
  )
}
