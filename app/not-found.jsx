import Link from 'next/link'

export default function NotFound() {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '60vh',
      fontFamily: 'var(--font-body)',
      gap: '16px'
    }}>
      <h1 style={{ fontSize: '72px', fontWeight: 800, margin: 0 }}>404</h1>
      <p style={{ color: '#6b6b6b' }}>Esta página no existe.</p>
      <Link href="/" className="store-action back">
        Volver al inicio
      </Link>
    </div>
  )
}

