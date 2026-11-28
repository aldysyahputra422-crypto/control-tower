import Link from 'next/link'
import { FileText, LayoutDashboard, Thermometer, Truck, type LucideIcon } from 'lucide-react'

type Item = { href: string; label: string; icon: LucideIcon }

const ITEMS: Item[] = [
  { href: '/', label: 'Dasbor', icon: LayoutDashboard },
  { href: '/#fefo', label: 'FEFO & suhu', icon: Thermometer },
  { href: '/checkin', label: 'Portal sopir', icon: Truck },
  { href: '/studi-kasus', label: 'Studi kasus', icon: FileText },
]

/** Rel navigasi kiri: ikon 16 selalu dengan teks (§10.5). Aktif = permukaan naik + garis tipis, bukan lime. */
export function Rail({ active = '/' }: { active?: '/' | '/studi-kasus' }) {
  return (
    <nav aria-label="Navigasi utama" className="hidden w-[92px] shrink-0 flex-col items-center gap-6 py-6 md:flex">
      <Link href="/" aria-label="Control Tower, beranda" className="grid size-10 place-items-center rounded-card bg-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
        <span aria-hidden className="size-3.5 rounded-[4px] bg-lime" />
      </Link>
      <ul className="flex w-full flex-col items-stretch gap-1 px-2">
        {ITEMS.map((it) => {
          const Icon = it.icon
          const on = it.href === active
          return (
            <li key={it.href}>
              <Link
                href={it.href}
                aria-current={on ? 'page' : undefined}
                className={`flex flex-col items-center gap-1 rounded-control px-1 py-2 text-center text-[12px] leading-4 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                  on ? 'bg-card text-ink shadow-[inset_0_0_0_1px_var(--color-hairline-strong)]' : 'text-ink-2 hover:bg-raised hover:text-ink'
                }`}
              >
                <Icon aria-hidden size={16} strokeWidth={1.5} />
                {it.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
