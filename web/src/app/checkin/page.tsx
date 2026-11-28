import type { Metadata, Viewport } from 'next'
import Link from 'next/link'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { db } from '@/lib/db/client'
import { warehouses } from '@/lib/db/schema'
import { BOOKING_HORIZON_DAYS, WAREHOUSE_ORDER } from '@/lib/domain/constants'
import { addDays, todayWIB } from '@/lib/domain/dates'
import { CheckinForm } from '@/components/checkin/CheckinForm'
import { ensureSeeded } from '@/lib/demo/ensure-seeded'

export const metadata: Metadata = {
  title: 'Portal Check-In Sopir · Control Tower',
  description: 'Daftarkan truk ke gudang sebelum berangkat. Kuota 2 truk per gudang per hari.',
}

export const viewport: Viewport = { themeColor: '#F2F3F5' }

const ORDER: readonly string[] = WAREHOUSE_ORDER

async function Portal() {
  await connection() // tanggal WIB & DB dibaca per permintaan
  await ensureSeeded()
  const today = todayWIB()
  const rows = await db.select({ code: warehouses.code, name: warehouses.name, city: warehouses.city }).from(warehouses)
  const rank = (c: string) => (ORDER.indexOf(c) + 1 || 99)
  rows.sort((a, b) => rank(a.code) - rank(b.code))
  return (
    <CheckinForm
      warehouses={rows} today={today} maxDate={addDays(today, BOOKING_HORIZON_DAYS)}
      demo={process.env.DEMO_MODE === 'true'}
    />
  )
}

function PortalSkeleton() {
  return (
    <div aria-busy="true" aria-label="Memuat formulir" className="flex flex-col gap-3">
      {[132, 320, 260].map((h, i) => (
        <div key={i} className="animate-pulse rounded-panel bg-card" style={{ height: h }} />
      ))}
    </div>
  )
}

export default function CheckinPage() {
  return (
    <main className="mx-auto w-full max-w-[480px] px-4 pb-16 pt-4">
      <header className="mb-6">
        <div className="flex h-11 items-center justify-between">
          <span className="flex items-center gap-2 text-[14px] font-medium text-ink">
            <span aria-hidden className="size-3 rounded-[3px] bg-lime" />
            Control Tower
          </span>
          <Link
            href="/"
            className="-mr-2 inline-flex h-11 items-center gap-1 rounded-full px-3 text-[14px] text-neutral-600 hover:bg-card hover:text-ink focus-visible:outline-2 focus-visible:outline-ink"
          >
            <svg aria-hidden viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10 3.5 5.5 8l4.5 4.5" />
            </svg>
            Dasbor
          </Link>
        </div>
        <h1 className="mt-5 text-[30px] leading-[1.1] font-light tracking-[-0.02em] text-ink">Portal Check-In Sopir</h1>
        <p className="mt-2 text-[15px] leading-snug text-neutral-600">
          Daftarkan truk sebelum berangkat. Tiap gudang menerima 2 truk per hari.
        </p>
      </header>
      <Suspense fallback={<PortalSkeleton />}>
        <Portal />
      </Suspense>
    </main>
  )
}
