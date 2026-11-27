import type { ReactNode } from 'react'

/** Judul kartu: kotak lime 12px + teks. */
export function CardTitle({ id, children, as: Tag = 'h2' }: { id?: string; children: ReactNode; as?: 'h2' | 'h3' }) {
  return (
    <Tag id={id} className="flex items-center gap-2.5 text-[15px] font-medium text-ink">
      <span aria-hidden className="size-3 shrink-0 rounded-[3px] bg-lime" />
      {children}
    </Tag>
  )
}

export function Card({ children, className = '', ...rest }: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLElement>) {
  return (
    <section {...rest} className={`rounded-card bg-card p-5 ${className}`}>
      {children}
    </section>
  )
}

export function Chevron({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className={`size-4 shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 3.5 10.5 8 6 12.5" />
    </svg>
  )
}

export const btnPrimary =
  'inline-flex h-14 w-full items-center justify-center rounded-full bg-ink px-6 text-[16px] font-medium text-white transition-colors hover:bg-black active:bg-black disabled:cursor-not-allowed disabled:bg-ink/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'

export const btnSecondary =
  'inline-flex h-14 w-full items-center justify-center rounded-full bg-card px-6 text-[16px] font-medium text-ink ring-1 ring-black/10 ring-inset transition-colors hover:bg-card-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink'
