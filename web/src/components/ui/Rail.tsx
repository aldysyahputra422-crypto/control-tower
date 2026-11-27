import Link from 'next/link'
import type { ReactNode } from 'react'
import { icons } from './icons'

type Item = { href: string; label: string; icon: ReactNode; active?: boolean }

const ITEMS: Item[] = [
  { href: '/', label: 'Control Tower', icon: icons.dashboard, active: true },
  { href: '/checkin', label: 'Portal sopir', icon: icons.truck },
  { href: '/#fefo', label: 'Matriks FEFO & suhu', icon: icons.thermometer },
  { href: '/studi-kasus', label: 'Studi kasus', icon: icons.document },
]

/** Rel ikon kiri. Ikon digambar sendiri (garis 1,6px). */
export function Rail() {
  return (
    <nav aria-label="Navigasi utama" className="hidden w-[76px] shrink-0 flex-col items-center gap-8 border-r border-line py-7 md:flex">
      <Link href="/" aria-label="Control Tower, beranda" className="flex flex-col items-center gap-1.5 text-ink">
        <span aria-hidden className="grid size-11 place-items-center rounded-full bg-ink">
          <span className="size-3.5 rounded-[4px] bg-lime" />
        </span>
        <span className="text-[11px] font-medium tracking-wide">CT</span>
      </Link>
      <ul className="flex flex-col items-center gap-3">
        {ITEMS.map((it) => (
          <li key={it.href}>
            <Link
              href={it.href}
              aria-label={it.label}
              title={it.label}
              aria-current={it.active ? 'page' : undefined}
              className={`grid size-11 place-items-center rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                it.active ? 'bg-lime text-ink' : 'text-neutral-500 ring-1 ring-line ring-inset hover:bg-card-soft hover:text-ink'
              }`}
            >
              {it.icon}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
