import type { HTMLAttributes, ReactNode } from 'react'

type Props = { children: ReactNode; className?: string } & HTMLAttributes<HTMLElement>

/** Panel putih radius 20 di atas latar halaman; satu tingkat saja (tidak ada kartu di dalam kartu). */
export function Card({ children, className = '', ...rest }: Props) {
  return (
    <section {...rest} className={`rounded-panel border border-hairline-strong bg-card p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)] md:p-6 ${className}`}>
      {children}
    </section>
  )
}
