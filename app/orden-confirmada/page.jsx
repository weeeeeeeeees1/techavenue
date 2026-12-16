'use client'
import { useSearchParams } from 'next/navigation'
import { estadoConfirmacion } from '@/lib/checkout.mjs'
import Link from 'next/link'
import { Suspense, useEffect, useState } from 'react'

function ConsultarPedido({ orden, emailAnterior }) {
  const [resultado, setResultado] = useState(null)
  const [consulta, setConsulta] = useState(null)

  useEffect(() => {
    let email = consulta?.email || emailAnterior
    if (!email) {
      try { email = sessionStorage.getItem('pedido:' + orden) } catch { /* Solicitar correo */ }
    }
    const controller = new AbortController()
    const limite = setTimeout(() => {
      controller.abort()
      setResultado({ estado: 'consultar' })
    }, 30000)
    let timer
    let intentos = 0

    async function buscar() {
      if (!email) {
        clearTimeout(limite)
        setResultado({ estado: 'correo' })
        return
      }
      try {
        const res = await fetch('/api/estado-pedido', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orden, email }),
          signal: controller.signal,
        })
        if (!res.ok) throw new Error('Consulta no disponible')
        const { pedido } = await res.json()
        if (controller.signal.aborted) return
        const estado = estadoConfirmacion(pedido)
        if (estado === 'pagado') {
          try {
            const key = 'intento:' + orden
            const saved = JSON.parse(sessionStorage.getItem(key))
            if (saved && sessionStorage.getItem(saved.clave) === saved.intento) {
              sessionStorage.removeItem(saved.clave)
            }
            sessionStorage.removeItem(key)
          } catch { /* La confirmación no depende del almacenamiento local. */ }
        }
        if (estado === 'pendiente' && ++intentos < 10) {
          timer = setTimeout(buscar, 2000)
          return
        }
        clearTimeout(limite)
        setResultado({ estado, pedido })
      } catch {
        clearTimeout(limite)
        if (!controller.signal.aborted) setResultado({ estado: 'consultar' })
      }
    }
    buscar()
    return () => {
      controller.abort()
      clearTimeout(limite)
      clearTimeout(timer)
    }
  }, [orden, emailAnterior, consulta])

  if (resultado?.estado === 'transferencia') {
    return <ConfirmacionTransferencia orden={orden} nombre={resultado.pedido.nombre} total={resultado.pedido.total} />
  }
  if (resultado?.estado === 'pagado') {
    return <ConfirmacionPago orden={orden} pedido={resultado.pedido} />
  }
  return (
    <div style={{ maxWidth: 520, margin: '0 auto', padding: '72px 24px', textAlign: 'center' }}>
      <h1 aria-live="polite">{!resultado ? 'Consultando tu pedido…' :
        resultado.estado === 'pendiente' ? 'Pago pendiente de verificación' : 'Consultá tu pedido'}</h1>
      <p style={{ margin: '16px 0', overflowWrap: 'anywhere' }}>Orden {orden}</p>
      {resultado && (
        <>
          {resultado.estado !== 'correo' && (
            <p role="status">No pudimos confirmar el pago. Revisá el estado del pedido antes de volver a pagar.</p>
          )}
          <form style={{ display: 'grid', gap: 12, margin: '20px 0' }} onSubmit={event => {
            event.preventDefault()
            setResultado(null)
            setConsulta({ email: event.currentTarget.elements.correo.value.trim() })
          }}>
            <label htmlFor="correo">Correo del pedido</label>
            <input id="correo" name="correo" type="email" required autoComplete="email" style={{ padding: 12 }} />
            <button className="store-action">Consultar</button>
          </form>
          <Link href="/estado-pedido">Ver estado del pedido</Link>
        </>
      )}
    </div>
  )
}

function ConfirmacionContent() {
  const params = useSearchParams()
  const orden = params.get('orden')
  if (!orden) return <div style={{ padding: 48, textAlign: 'center' }}>
    <h1>Falta el número de orden</h1>
    <Link className="store-action" href="/estado-pedido">Consultar mi pedido</Link>
  </div>
  const emailAnterior = params.get('email') || ''
  return <ConsultarPedido key={orden + ':' + emailAnterior} orden={orden} emailAnterior={emailAnterior} />
}

function ConfirmacionPago({ orden, pedido }) {
  return (
    <div style={{ maxWidth: 520, margin: '0 auto', padding: '72px 32px 96px', textAlign: 'center' }}>
      <div style={{ width: 64, height: 64, background: '#F0FDF4', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#16A34A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 6 9 17l-5-5"/>
        </svg>
      </div>

      <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(32px, 5vw, 48px)', color: 'var(--black)', letterSpacing: '-0.02em', marginBottom: 10 }}>
        ¡Pago confirmado!
      </h1>
      <p style={{ color: 'var(--gray-600)', fontSize: 15, marginBottom: 28, lineHeight: 1.6 }}>
        Gracias por tu compra, {pedido.nombre}.
      </p>

      <div style={{ background: '#EEF2FF', borderRadius: 8, padding: '16px 24px', marginBottom: 24, display: 'inline-block' }}>
        <div style={{ fontSize: 11, color: '#3730A3', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>Numero de orden</div>
        <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 24, color: '#1E3A8A', letterSpacing: '-0.01em' }}>{orden}</div>
      </div>

      <div style={{ background: 'var(--gray-100)', borderRadius: 8, padding: '16px 24px', marginBottom: 24, textAlign: 'left' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontSize: 13, color: 'var(--gray-600)' }}>Total pagado</span>
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 24, color: 'var(--black)' }}>₡{pedido.total?.toLocaleString('es-CR')}</span>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
        <a href={`https://wa.me/50663409795?text=${encodeURIComponent('Hola, tengo una consulta sobre mi pedido ' + orden)}`} target="_blank" rel="noreferrer" className="store-action">Contactar por WhatsApp</a>
        <Link href="/" className="store-action">Seguir comprando</Link>
      </div>
    </div>
  )
}

function ConfirmacionTransferencia({ orden, nombre, total }) {
  const mensajeWA = 'Hola! Acabo de realizar un pedido en TechAvenue. Mi numero de orden es ' + orden + ' por un total de ₡' + total.toLocaleString('es-CR') + '. Adjunto el comprobante de transferencia.'

  return (
    <div style={{ maxWidth: 520, margin: '0 auto', padding: '72px 32px 96px', textAlign: 'center' }}>

      <div style={{ width: 64, height: 64, background: '#EEF2FF', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#1E3A8A" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 6 9 17l-5-5"/>
        </svg>
      </div>

      <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(32px, 5vw, 48px)', color: 'var(--black)', letterSpacing: '-0.02em', marginBottom: 10 }}>
        Pedido confirmado!
      </h1>
      <p style={{ color: 'var(--gray-600)', fontSize: 15, marginBottom: 28, lineHeight: 1.6 }}>
        Gracias por tu compra, <strong>{nombre}</strong>. Realiza la transferencia con los datos de abajo y envianos el comprobante por WhatsApp.
      </p>

      <div style={{ background: '#EEF2FF', borderRadius: 8, padding: '16px 24px', marginBottom: 24, display: 'inline-block' }}>
        <div style={{ fontSize: 11, color: '#3730A3', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 4 }}>Numero de orden</div>
        <div style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 24, color: '#1E3A8A', letterSpacing: '-0.01em' }}>{orden}</div>
      </div>

      <div style={{ background: 'var(--gray-100)', borderRadius: 8, padding: '16px 24px', marginBottom: 16, textAlign: 'left' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontSize: 13, color: 'var(--gray-600)' }}>Total a transferir</span>
          <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 24, color: 'var(--black)' }}>₡{total.toLocaleString('es-CR')}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: '#16a34a', fontWeight: 600, marginTop: 6 }}>
          <span>Envio</span><span>Gratis</span>
        </div>
      </div>

      <div style={{ background: '#EEF2FF', border: '1px solid #C7D2FE', borderRadius: 8, padding: '16px 20px', marginBottom: 24, textAlign: 'left' }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: '#1E3A8A', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 12 }}>
          Datos para tu transferencia bancaria
        </div>
        <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
          <tbody>
            <tr><td style={{ color: '#6b6b6b', padding: '4px 0', width: 110 }}>Banco</td><td style={{ fontWeight: 600, color: '#1E3A8A' }}>Banco Promerica</td></tr>
            <tr><td style={{ color: '#6b6b6b', padding: '4px 0' }}>IBAN</td><td style={{ fontWeight: 600, color: '#1E3A8A' }}>CR53010200009691543011</td></tr>
            <tr><td style={{ color: '#6b6b6b', padding: '4px 0' }}>A nombre de</td><td style={{ fontWeight: 600, color: '#1E3A8A' }}>Juan Paulo Ulate Barcelli</td></tr>
            <tr><td style={{ color: '#6b6b6b', padding: '4px 0' }}>Monto exacto</td><td style={{ fontWeight: 700, color: '#1E3A8A', fontSize: 15 }}>₡{total.toLocaleString('es-CR')}</td></tr>
          </tbody>
        </table>
      </div>

      <div style={{ background: '#FFF8E1', border: '1px solid #F9BE16', borderRadius: 8, padding: '12px 16px', marginBottom: 24, fontSize: 13, color: '#7D5A00', textAlign: 'left' }}>
        Guardá el número de orden para consultar el estado de tu pedido.
      </div>

      <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
        <a href={'https://wa.me/50663409795?text=' + encodeURIComponent(mensajeWA)} target="_blank" rel="noreferrer" className="store-action">Enviar comprobante por WhatsApp</a>
        <Link href="/" className="store-action">Seguir comprando</Link>
      </div>
    </div>
  )
}

export default function OrdenConfirmadaPage() {
  return (
    <Suspense>
      <ConfirmacionContent />
    </Suspense>
  )
}
