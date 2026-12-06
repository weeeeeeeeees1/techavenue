import './globals.css'
import Navbar from '../components/Navbar'
import Providers from '../components/Providers'
import { Suspense } from 'react'
import { Analytics } from '@vercel/analytics/next'
import { Barlow, Barlow_Condensed } from 'next/font/google'

// Fuentes auto-hospedadas por next/font: se descargan en build y se sirven con
// el resto de assets estáticos (sin requests a Google en el navegador, sin
// layout shift). Exponen variables CSS que globals.css consume vía
// --font-body / --font-display.
const barlow = Barlow({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600'],
  display: 'swap',
  variable: '--font-barlow',
})

const barlowCondensed = Barlow_Condensed({
  subsets: ['latin'],
  weight: ['400', '600', '700', '800'],
  display: 'swap',
  variable: '--font-barlow-condensed',
})

export const dynamic = 'force-dynamic'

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
    <html lang="es" className={`${barlow.variable} ${barlowCondensed.variable}`}>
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