import type { HTMLAttributes, ReactNode } from 'react'

type Props = { children: ReactNode; className?: string; tone?: 'white' | 'soft' } & HTMLAttributes<HTMLElement>

/** Kartu radius 24px tanpa bayangan. `soft` = abu lembut untuk dipakai di dalam bingkai putih. */
export function Card({ children, className = '', tone = 'white', ...rest }: Props) {
  const bg = tone === 'soft' ? 'bg-card-soft' : 'bg-card'
  return (
    <section {...rest} className={`rounded-card ${bg} p-5 ${className}`}>
      {children}
    </section>
  )
}
