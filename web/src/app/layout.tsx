import type { Metadata } from 'next'
import { GeistSans } from 'geist/font/sans'
import { GeistMono } from 'geist/font/mono'
import Script from 'next/script'
import { GUIDE_BOOT } from '@/lib/guide'
import './globals.css'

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
