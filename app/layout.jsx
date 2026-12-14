import './globals.css'
import Navbar from '../components/Navbar'
import Providers from '../components/Providers'
import { Suspense } from 'react'
import { Analytics } from '@vercel/analytics/next'
import { Manrope } from 'next/font/google'

const manrope = Manrope({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-manrope',
})

export const metadata = {
  metadataBase: new URL('https://techavenuecr.com'),
  title: {
    default: 'TechAvenue CR — Tecnología en Costa Rica',
    template: '%s — TechAvenue CR',
  },
  description: 'Comprá componentes, periféricos, laptops y accesorios en TechAvenue Costa Rica. Garantía oficial, envío a todo el país.',
  applicationName: 'TechAvenue',
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    locale: 'es_CR',
    url: '/',
    siteName: 'TechAvenue CR',
    title: 'TechAvenue CR — Tecnología en Costa Rica',
    description: 'Componentes, periféricos, laptops y accesorios en Costa Rica. Garantía oficial, envío a todo el país.',
    images: [{ url: '/TITULO.AMARILLO.NEGRO.png', alt: 'TechAvenue CR' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'TechAvenue CR — Tecnología en Costa Rica',
    description: 'Componentes, periféricos, laptops y accesorios en Costa Rica. Garantía oficial, envío a todo el país.',
    images: ['/TITULO.AMARILLO.NEGRO.png'],
  },
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }) {
  return (
    <html lang="es" className={manrope.variable}>
      <body>
        <Providers>
          <Suspense fallback={null}>
            <Navbar />
            {children}
          </Suspense>
        </Providers>
        <Analytics />
      </body>
    </html>
  )
}