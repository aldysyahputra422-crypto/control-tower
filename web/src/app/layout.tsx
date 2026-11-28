import type { Metadata } from 'next'
import { GeistSans } from 'geist/font/sans'
import localFont from 'next/font/local'
import Script from 'next/script'
import { GUIDE_BOOT } from '@/lib/guide'
import './globals.css'

// Geist Mono hanya untuk kode kecil (ID batch, suhu): tidak di-preload agar tidak bersaing dengan LCP.
// Sama dengan geist/font/mono, ditambah preload: false.
const GeistMono = localFont({
  src: '../../node_modules/geist/dist/fonts/geist-mono/GeistMono-Variable.woff2',
  variable: '--font-geist-mono',
  preload: false,
  adjustFontFallback: false,
  fallback: ['ui-monospace', 'SFMono-Regular', 'Roboto Mono', 'Menlo', 'Monaco', 'Liberation Mono', 'DejaVu Sans Mono', 'Courier New', 'monospace'],
  weight: '100 900',
})

export const metadata: Metadata = {
  title: 'Control Tower',
  description: 'Pusat kendali 4 gudang cold-chain Jawa Timur',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${GeistSans.variable} ${GeistMono.variable} antialiased`}>
      <body className="min-h-screen">
        {/* panel "Cara membaca" yang pernah ditutup disembunyikan sebelum hidrasi (tanpa kedip, tanpa geser) */}
        <Script id="ct-guide-boot" strategy="beforeInteractive">{GUIDE_BOOT}</Script>
        {children}
      </body>
    </html>
  )
}
