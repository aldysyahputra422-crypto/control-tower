import { existsSync } from 'node:fs'
import path from 'node:path'
import type { Metadata } from 'next'
import Link from 'next/link'
import { connection } from 'next/server'
import { Suspense, type ReactNode } from 'react'
import { sql } from 'drizzle-orm'
import { Play } from 'lucide-react'
import { BigNumber } from '@/components/ui/BigNumber'
import { Card } from '@/components/ui/Card'
import { Rail } from '@/components/ui/Rail'
import { caseStudyNumbers, type CaseStudyNumbers } from '@/lib/case-study'
import {
  APPROACH, ATTRIBUTION, CREDITS, HERO, IMPACT, LIMITS, LINKS, META, PROBLEM, PROVENANCE, REPO_URL, VIDEO,
} from '@/lib/case-study-copy'
import { db } from '@/lib/db/client'
import { routes } from '@/lib/db/schema'
import { todayWIB } from '@/lib/domain/dates'
import { formatPct, rupiahParts } from '@/lib/format'
import { DEFAULT_FILTERS } from '@/lib/queries/filters'
import { getTowerData } from '@/lib/queries/tower'
import { getScope } from '@/lib/session'
import { adviceImpact } from '@/lib/tower-view'

export const metadata: Metadata = { title: META.title, description: META.description }

const link = 'font-medium text-ink underline decoration-ink/25 underline-offset-[3px] hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink rounded-sm'
const h2 = 'text-[20px] leading-7 font-medium text-ink'

function Rupiah({ n, testId }: { n: number; testId?: string }) {
  const p = rupiahParts(n)
  return <BigNumber testId={testId} dataRp={n} prefix={`${p.sign}${p.prefix}`} value={p.value} unit={p.unit || undefined} />
}

function Section({ id, title, children, className = '' }: { id: string; title: string; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={`${id}-h`} className={`border-t border-hairline-strong pt-8 ${className}`}>
      <h2 id={`${id}-h`} className={h2}>{title}</h2>
      {children}
    </section>
  )
}

function Lead({ lead, body }: { lead: string; body: string }) {
  return <p className="text-[15px] leading-6 text-ink-2"><span className="font-medium text-ink">{lead}</span> {body}</p>
}

function RepoLink({ path: p, children }: { path?: string; children: ReactNode }) {
  if (!REPO_URL) return <span className="text-muted">{LINKS.repoPending}</span>
  return <a className={link} href={p ? `${REPO_URL}/blob/main/${p}` : REPO_URL}>{children}</a>
}

function Hero() {
  return (
    <header className="max-w-[760px]">
      <p className="text-[13px] leading-5 text-ink-2">{HERO.eyebrow}</p>
      <h1 className="mt-2 text-[28px] leading-9 font-medium tracking-[-0.01em] text-ink md:text-[34px] md:leading-[42px]">{HERO.title}</h1>
      <p className="mt-4 text-[16px] leading-7 text-ink-2">{HERO.lede}</p>
      <p className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[14px]">
        <Link className={link} href="/">{LINKS.dashboard}</Link>
        <Link className={link} href="/checkin">{LINKS.portal}</Link>
        <RepoLink>{LINKS.repo}</RepoLink>
      </p>
    </header>
  )
}

function Problem() {
  return (
    <Section id="masalah" title={PROBLEM.heading}>
      <ol className="mt-4 grid gap-5 md:grid-cols-3 md:gap-8">
        {PROBLEM.items.map((it) => <li key={it.lead}><Lead lead={it.lead} body={it.body} /></li>)}
      </ol>
    </Section>
  )
}

function Approach() {
  return (
    <Section id="pendekatan" title={APPROACH.heading}>
      <h3 className="sr-only">{APPROACH.flowLabel}</h3>
      <ol aria-label={APPROACH.flowLabel} className="mt-4 flex flex-col gap-2 md:flex-row md:items-stretch md:gap-0">
        {APPROACH.flow.map((s, i) => (
          <li key={s.name} className="flex flex-col md:flex-1 md:flex-row md:items-center">
            {i > 0 ? <span aria-hidden className="pl-4 text-[14px] leading-4 text-muted md:px-2 md:pl-2">
              <span className="md:hidden">↓</span><span className="hidden md:inline">→</span>
            </span> : null}
            <div className="flex-1 rounded-card bg-card px-4 py-3 shadow-[inset_0_0_0_1px_var(--color-hairline)]">
              <p className="text-[14px] leading-5 font-medium text-ink">{s.name}</p>
              <p className="text-[13px] leading-5 text-ink-2">{s.note}</p>
            </div>
          </li>
        ))}
      </ol>
      <h3 className="mt-8 text-[16px] leading-6 font-medium text-ink">{APPROACH.decisionsHeading}</h3>
      <ul className="mt-3 grid gap-x-8 gap-y-4 md:grid-cols-2">
        {APPROACH.decisions.map((d) => <li key={d.lead}><Lead lead={d.lead} body={d.body} /></li>)}
      </ul>
    </Section>
  )
}

function Figure({ label, value, detail, testId }: { label: string; value: ReactNode; detail: ReactNode; testId: string }) {
  return (
    <div data-testid={testId} className="flex min-w-0 flex-col border-t border-hairline pt-4">
      <h3 className="text-[14px] leading-5 font-medium text-ink-2">{label}</h3>
      <div className="mt-1">{value}</div>
      <div className="mt-2 text-[13px] leading-5 text-ink-2">{detail}</div>
    </div>
  )
}

function Impact({ n }: { n: CaseStudyNumbers }) {
  return (
    <Card aria-labelledby="dampak-h" className="md:p-8">
      <h2 id="dampak-h" className={h2}>{IMPACT.heading}</h2>
      <p className="mt-2 max-w-[760px] text-[14px] leading-6 text-ink-2">{IMPACT.intro}</p>
      <div className="mt-6 grid gap-x-8 gap-y-6 md:grid-cols-2 xl:grid-cols-4">
        <Figure testId="cs-var-block" label={IMPACT.var.label} value={<Rupiah n={n.valueAtRisk} testId="cs-var" />} detail={IMPACT.var.detail(n)} />
        <Figure testId="cs-demurrage-block" label={IMPACT.demurrage.label} value={<Rupiah n={n.demurrage.rupiah} testId="cs-demurrage" />} detail={IMPACT.demurrage.detail(n)} />
        <Figure testId="cs-akurasi-block" label={IMPACT.accuracy.label} value={<BigNumber testId="cs-akurasi" value={formatPct(n.stockAccuracy)} />} detail={IMPACT.accuracy.detail(n)} />
        <Figure
          testId="cs-rute-block" label={IMPACT.routes.label}
          value={<BigNumber value={IMPACT.routes.value(n)} unit={IMPACT.routes.unit} />}
          detail={<>
            <ul className="flex flex-col gap-1">{n.slowRoutes.map((r) => <li key={r.label}>{IMPACT.routes.line(r)}</li>)}</ul>
            <p className="mt-2 text-muted">{IMPACT.routes.note}</p>
          </>}
        />
      </div>
      {n.topAdvice.length ? (
        <div className="mt-8">
          <h3 className="text-[16px] leading-6 font-medium text-ink">{IMPACT.adviceHeading}</h3>
          <ol className="mt-2 divide-y divide-hairline border-y border-hairline">
            {n.topAdvice.map((a) => (
              <li key={a.title} className="flex flex-col gap-1 py-3 md:flex-row md:items-baseline md:justify-between md:gap-6">
                <div className="min-w-0">
                  <p className="text-[14px] leading-5 font-medium text-ink">{a.title}</p>
                  <p className="text-[13px] leading-5 text-ink-2">{a.reason}</p>
                </div>
                <p className="shrink-0 text-[13px] leading-5 text-ink tabular-nums md:max-w-[300px] md:text-right">{IMPACT.adviceImpact(adviceImpact(a), a.impactRp)}</p>
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </Card>
  )
}

function Provenance() {
  return (
    <Section id="asal-data" title={PROVENANCE.heading}>
      <p className="mt-2 text-[14px] leading-6 text-ink-2">{PROVENANCE.intro}</p>
      <div className="mt-4 rounded-panel bg-card px-5 py-2 md:px-6">
        <table className="w-full border-collapse text-left text-[14px] leading-5">
          <thead className="hidden md:table-header-group">
            <tr className="border-b border-hairline-strong text-[13px] text-muted">
              {PROVENANCE.columns.map((c) => <th key={c} scope="col" className="py-3 pr-6 font-normal">{c}</th>)}
            </tr>
          </thead>
          <tbody>
            {PROVENANCE.rows.map((r) => (
              <tr key={r.data} className="block border-b border-hairline py-3 last:border-b-0 md:table-row md:py-0">
                <th scope="row" className="block font-medium text-ink md:table-cell md:w-[30%] md:py-3 md:pr-6 md:align-top">{r.data}</th>
                <td className={`block md:table-cell md:w-[22%] md:py-3 md:pr-6 md:align-top ${r.real ? 'font-medium text-ink' : 'text-ink-2'}`}>
                  {r.source}
                </td>
                <td className="mt-1 block text-ink-2 md:mt-0 md:table-cell md:py-3 md:align-top">{r.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[13px] leading-5 text-ink-2">
        Asumsi lengkap:{' '}
        {PROVENANCE.files.map((f, i) => (
          <span key={f}>{i > 0 ? ', ' : ''}{REPO_URL ? <RepoLink path={f}>{f}</RepoLink> : <code className="font-mono text-[12px] text-ink">{f}</code>}</span>
        ))}.
      </p>
    </Section>
  )
}

function Attribution() {
  return (
    <section aria-labelledby="atribusi-h" data-testid="atribusi">
      <h2 id="atribusi-h" className="text-[16px] leading-6 font-medium text-ink">{ATTRIBUTION.heading}</h2>
      <p className="mt-2 text-[14px] leading-6 text-ink">{ATTRIBUTION.citation}</p>
      <p className="mt-1 text-[14px] leading-6 text-ink-2">
        <a className={link} href={ATTRIBUTION.datasetUrl}>data.mendeley.com/datasets/8gx2fvg2k6/5</a>
        {' · DOI '}{ATTRIBUTION.doi}{' · Lisensi '}
        <a className={link} href={ATTRIBUTION.licenseUrl} rel="license">{ATTRIBUTION.license}</a>
      </p>
      <p className="mt-2 text-[13px] leading-5 text-ink-2">{ATTRIBUTION.changes}</p>
    </section>
  )
}

function Video({ available }: { available: boolean }) {
  return (
    <section aria-labelledby="video-h">
      <h2 id="video-h" className="text-[16px] leading-6 font-medium text-ink">{VIDEO.heading}</h2>
      {available ? (
        <figure className="mt-3">
          <video controls preload="metadata" src={VIDEO.src} className="aspect-video w-full rounded-card bg-ink" />
          <figcaption className="mt-2 text-[13px] leading-5 text-ink-2">{VIDEO.caption}</figcaption>
        </figure>
      ) : (
        <div data-testid="video-poster" className="mt-3 flex aspect-video w-full flex-col items-center justify-center gap-3 rounded-card bg-raised px-6 text-center shadow-[inset_0_0_0_1px_var(--color-hairline)]">
          <span aria-hidden className="grid size-11 place-items-center rounded-full bg-card text-ink-2 shadow-[inset_0_0_0_1px_var(--color-hairline-strong)]">
            <Play size={18} strokeWidth={1.5} />
          </span>
          <p className="text-[15px] leading-6 font-medium text-ink">{VIDEO.placeholderTitle}</p>
          <p className="max-w-[360px] text-[13px] leading-5 text-ink-2">{VIDEO.placeholderBody}</p>
        </div>
      )}
    </section>
  )
}

function Closing() {
  return (
    <div className="grid gap-8 border-t border-hairline-strong pt-8 md:grid-cols-2">
      <section aria-labelledby="batas-h">
        <h2 id="batas-h" className="text-[16px] leading-6 font-medium text-ink">{LIMITS.heading}</h2>
        <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-5 text-[14px] leading-6 text-ink-2 marker:text-muted">
          {LIMITS.items.map((t) => <li key={t}>{t}</li>)}
        </ul>
      </section>
      <section aria-labelledby="kredit-h">
        <h2 id="kredit-h" className="text-[16px] leading-6 font-medium text-ink">{CREDITS.heading}</h2>
        <ul className="mt-2 flex flex-col gap-1.5 text-[14px] leading-6 text-ink-2">
          {CREDITS.items.map((c) => (
            <li key={c.name}>
              <a className={link} href={c.url}>{c.name}</a> · {c.by} · {c.license}{'use' in c && c.use ? ` · ${c.use}` : ''}
            </li>
          ))}
        </ul>
        <p className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-[14px]">
          <Link className={link} href="/">{LINKS.dashboard}</Link>
          <Link className={link} href="/checkin">{LINKS.portal}</Link>
          <RepoLink>{LINKS.repo}</RepoLink>
        </p>
      </section>
    </div>
  )
}

async function CaseStudy() {
  await connection() // angka dihitung per permintaan dari data yang sama dengan dasbor
  const scope = await getScope()
  const d = await getTowerData({ scope, ...DEFAULT_FILTERS, today: todayWIB() })
  const [{ n: routesTotal }] = await db.select({ n: sql<number>`count(*)::int` }).from(routes)
  const n = caseStudyNumbers(d, routesTotal)
  const videoAvailable = existsSync(path.join(process.cwd(), 'public', VIDEO.src))
  return (
    <div className="flex flex-col gap-10">
      <Hero />
      <Problem />
      <Approach />
      <Impact n={n} />
      <Provenance />
      <div className="grid gap-8 border-t border-hairline-strong pt-8 md:grid-cols-2">
        <Attribution />
        <Video available={videoAvailable} />
      </div>
      <Closing />
    </div>
  )
}

function CaseStudySkeleton() {
  return (
    <div aria-busy="true" aria-label="Memuat studi kasus" className="flex flex-col gap-6">
      {[160, 180, 320, 420].map((h) => <div key={h} className="animate-pulse rounded-panel bg-card" style={{ height: h }} />)}
    </div>
  )
}

export default function CaseStudyPage() {
  return (
    <div className="mx-auto w-full max-w-[1680px] px-3 pb-10 md:px-4">
      <div className="flex min-h-10 flex-wrap items-center gap-x-2.5 gap-y-1 px-1 py-2 text-[13px] text-ink-2">
        <span className="inline-flex items-center gap-2"><span aria-hidden className="size-2 rounded-full bg-ink" />Proyek portofolio</span>
        <span aria-hidden className="text-muted">·</span>
        <Link href="/" className={link}>{LINKS.dashboard}</Link>
        <span aria-hidden className="text-muted">·</span>
        <Link href="/checkin" className={link}>{LINKS.portal}</Link>
      </div>
      <div className="flex">
        <Rail active="/studi-kasus" />
        <main className="min-w-0 flex-1 px-1 py-6 md:py-8 md:pr-3 md:pl-5">
          <div className="mx-auto max-w-[1120px]">
            <Suspense fallback={<CaseStudySkeleton />}>
              <CaseStudy />
            </Suspense>
          </div>
        </main>
      </div>
    </div>
  )
}
