'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCarrito } from '../../context/CartContext'

const ONVO_HABILITADO = process.env.NEXT_PUBLIC_ONVO_HABILITADO === 'true'

// Marcas de tarjeta que acepta ONVO (iconos inline, sin dependencias ni imágenes externas).
function CardBrands() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }} aria-label="Tarjetas aceptadas: Visa, Mastercard, American Express">
      {/* Visa */}
      <svg width="32" height="20" viewBox="0 0 32 20" role="img" aria-label="Visa">
        <rect x="0.5" y="0.5" width="31" height="19" rx="3" fill="#fff" stroke="#E6E8EC" />
        <text x="16" y="13.5" textAnchor="middle" fontFamily="Arial, Helvetica, sans-serif" fontWeight="700" fontStyle="italic" fontSize="8.5" letterSpacing="0.5" fill="#1A1F71">VISA</text>
      </svg>
      {/* Mastercard */}
      <svg width="32" height="20" viewBox="0 0 32 20" role="img" aria-label="Mastercard">
        <rect x="0.5" y="0.5" width="31" height="19" rx="3" fill="#fff" stroke="#E6E8EC" />
        <circle cx="13" cy="10" r="5.3" fill="#EB001B" />
        <circle cx="19" cy="10" r="5.3" fill="#F79E1B" />
        <path d="M16 5.63a5.3 5.3 0 0 0 0 8.74 5.3 5.3 0 0 0 0-8.74z" fill="#FF5F00" />
      </svg>
      {/* American Express */}
      <svg width="32" height="20" viewBox="0 0 32 20" role="img" aria-label="American Express">
        <rect x="0.5" y="0.5" width="31" height="19" rx="3" fill="#1F72CF" stroke="#1A66BC" />
        <text x="16" y="13" textAnchor="middle" fontFamily="Arial, Helvetica, sans-serif" fontWeight="700" fontSize="6.5" letterSpacing="0.3" fill="#fff">AMEX</text>
      </svg>
    </div>
  )
}

export default function CheckoutPage() {
  const router = useRouter()
  const { items, vaciar, actualizarPrecios } = useCarrito()
  const [form, setForm] = useState({
    nombre: '', apellido: '', provincia: '', canton: '',
    direccion: '', telefono: '', correo: '', notas: ''
  })
  const [metodoPago, setMetodoPago] = useState('anticipado')
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState(null)
  const [pagoCancelado, setPagoCancelado] = useState(false)

  useEffect(() => {
    // window is only available client-side, so this can't be a lazy useState initializer (would crash SSR).
    if (new URLSearchParams(window.location.search).get('onvo_cancelado') === '1') {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagoCancelado(true)
    }
  }, [])

  const subtotal = items.reduce((acc, p) => acc + p.precio * p.cantidad, 0)
  const envio = 0
  const total = subtotal + envio

  const set = (key, val) => setForm(prev => ({ ...prev, [key]: val }))

  const inputStyle = {
    width: '100%', padding: '10px 14px', fontSize: 14,
    border: '1.5px solid var(--gray-200)', borderRadius: 6,
    fontFamily: 'var(--font-body)', outline: 'none',
    background: 'var(--white)', color: 'var(--black)',
  }

  const labelStyle = {
    fontSize: 11, fontWeight: 700, letterSpacing: '0.07em',
    textTransform: 'uppercase', color: 'var(--gray-600)',
    display: 'block', marginBottom: 5,
  }

  const fieldStyle = { marginBottom: 14 }

  const handleSubmit = async () => {
    if (items.length === 0) {
      setError('Tu carrito está vacío.')
      return
    }
    const requeridos = ['nombre', 'apellido', 'provincia', 'canton', 'direccion', 'telefono', 'correo']
    for (const campo of requeridos) {
      if (!form[campo].trim()) {
        setError('Por favor completá todos los campos obligatorios.')
        return
      }
    }
    setCargando(true)
    setError(null)
    try {
      const tarjeta = metodoPago === 'onvo'
      // Keep the same attempt on a lost response, even across a reload.
      const lineas = items.map(p => [p.id, p.cantidad]).sort(([a], [b]) => a - b)
      const clave = 'checkout:' + JSON.stringify(lineas)
      let intento
      try {
        const candidato = sessionStorage.getItem(clave) || crypto.randomUUID()
        sessionStorage.setItem(clave, candidato)
        intento = candidato
      } catch { /* El servidor exige un intento solo si hay reservas. */ }
      const res = await fetch(tarjeta ? '/api/pagos/onvo/crear-sesion' : '/api/pedidos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, productos: items, total, envio, intento }),
      })
      const data = await res.json()
      if (!res.ok || !data.success) {
        if (res.status === 409 && data.actualizados) actualizarPrecios(data.actualizados)
        setError(data.error || 'No se pudo procesar el pedido. Intentá de nuevo.')
        return
      }

      // La confirmación consulta el pedido guardado. No envía importes ni nombres en la URL.
      try {
        if (!tarjeta) sessionStorage.removeItem(clave)
        else if (intento) sessionStorage.setItem('intento:' + data.numeroOrden, JSON.stringify({ clave, intento }))
        sessionStorage.setItem('pedido:' + data.numeroOrden, form.correo)
      } catch { /* El comprador puede volver a ingresar su correo. */ }
      if (tarjeta && !data.confirmado) {
        window.location.assign(data.url)
        return
      }
      vaciar()
      router.push('/orden-confirmada?orden=' + encodeURIComponent(data.numeroOrden))
    } catch {
      setError('No pudimos confirmar el pedido. Si ya pagaste, consultá con la tienda. Si no, volvé a intentar en esta pestaña con los mismos datos.')
    } finally {
      setCargando(false)
    }
  }

  if (items.length === 0) return (
    <div style={{ maxWidth: 520, margin: '0 auto', padding: '80px 32px', textAlign: 'center' }}>
      <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 32, color: 'var(--black)', marginBottom: 12 }}>Tu carrito está vacío</h1>
      <p style={{ color: 'var(--gray-600)', fontSize: 15, marginBottom: 28 }}>Agregá productos antes de proceder al checkout.</p>
      <Link href="/productos" className="store-action">Ver productos</Link>
    </div>
  )

  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: '56px 32px 96px' }}>
      <h1 style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 'clamp(32px, 5vw, 48px)', color: 'var(--black)', letterSpacing: '-0.02em', marginBottom: 40 }}>
        Checkout
      </h1>

      <div className="checkout-grid">

        <div>
          <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--black)', marginBottom: 16, paddingBottom: 10, borderBottom: '1px solid var(--gray-200)' }}>
            Datos de entrega
          </div>

          <div className="form-row-2">
            <div style={fieldStyle}>
              <label style={labelStyle}>Nombre *</label>
              <input style={inputStyle} value={form.nombre} onChange={e => set('nombre', e.target.value)} placeholder="Juan" />
            </div>
            <div style={fieldStyle}>
              <label style={labelStyle}>Apellido *</label>
              <input style={inputStyle} value={form.apellido} onChange={e => set('apellido', e.target.value)} placeholder="Pérez" />
            </div>
          </div>

          <div className="form-row-2">
            <div style={fieldStyle}>
              <label style={labelStyle}>Provincia *</label>
              <select style={inputStyle} value={form.provincia} onChange={e => set('provincia', e.target.value)}>
                <option value="">Seleccioná...</option>
                {['San José','Alajuela','Cartago','Heredia','Guanacaste','Puntarenas','Limón'].map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div style={fieldStyle}>
              <label style={labelStyle}>Cantón *</label>
              <input style={inputStyle} value={form.canton} onChange={e => set('canton', e.target.value)} placeholder="Central" />
            </div>
          </div>

          <div style={fieldStyle}>
            <label style={labelStyle}>Dirección exacta *</label>
            <input style={inputStyle} value={form.direccion} onChange={e => set('direccion', e.target.value)} placeholder="100m norte del parque, casa azul..." />
          </div>

          <div className="form-row-2">
            <div style={fieldStyle}>
              <label style={labelStyle}>Teléfono *</label>
              <input style={inputStyle} value={form.telefono} onChange={e => set('telefono', e.target.value)} placeholder="6340-9795" />
            </div>
            <div style={fieldStyle}>
              <label style={labelStyle}>Correo electrónico *</label>
              <input style={inputStyle} type="email" value={form.correo} onChange={e => set('correo', e.target.value)} placeholder="correo@email.com" />
            </div>
          </div>

          <div style={fieldStyle}>
            <label style={labelStyle}>Notas adicionales (opcional)</label>
            <textarea style={{ ...inputStyle, height: 80, resize: 'vertical' }} value={form.notas} onChange={e => set('notas', e.target.value)} placeholder="Instrucciones especiales de entrega..." />
          </div>

          <div style={{ marginTop: 8, padding: '14px 16px', background: 'var(--gray-100)', borderRadius: 8, fontSize: 13, color: 'var(--gray-600)', lineHeight: 1.6 }}>
            <div style={{ fontWeight: 700, color: 'var(--black)', marginBottom: 8, fontSize: 12, textTransform: 'uppercase', letterSpacing: '0.07em' }}>Tiempos de procesamiento</div>
            <div style={{ marginBottom: 4 }}><strong style={{ color: 'var(--black)' }}>Antes de las 5:30 p.m.</strong> — Pedidos confirmados antes de esa hora se procesan el mismo día hábil.</div>
            <div style={{ marginBottom: 4 }}><strong style={{ color: 'var(--black)' }}>Después de las 5:30 p.m.</strong> — Se procesan el siguiente día hábil.</div>
            <div><strong style={{ color: 'var(--black)' }}>Sábado o Domingo</strong> — Pedidos del fin de semana se procesan el Lunes.</div>
          </div>

          {pagoCancelado && (
            <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 6, padding: '10px 14px', fontSize: 13, color: '#92400E', marginTop: 16 }}>
              Saliste del pago con tarjeta. Para retomarlo, elegí tarjeta y usá los mismos datos. Si ya pagaste, consultá con la tienda.
            </div>
          )}

        </div>

        <div>
          <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--black)', marginBottom: 16, paddingBottom: 10, borderBottom: '1px solid var(--gray-200)' }}>
            Resumen del pedido
          </div>

          <div style={{ marginBottom: 16 }}>
            {items.map(p => (
              <div key={p.id} style={{ display: 'flex', gap: 10, marginBottom: 12, alignItems: 'center' }}>
                <div style={{ width: 44, height: 44, background: 'var(--gray-100)', borderRadius: 6, flexShrink: 0, overflow: 'hidden' }}>
                  {p.imagen && <img src={p.imagen} alt={p.nombre} loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'contain', padding: 4 }} />}
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--black)' }}>{p.nombre}</div>
                  <div style={{ fontSize: 11, color: 'var(--gray-400)' }}>{p.marca} x{p.cantidad}</div>
                </div>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--black)', flexShrink: 0 }}>
                  ₡{(p.precio * p.cantidad).toLocaleString('es-CR')}
                </div>
              </div>
            ))}
          </div>

          <div style={{ borderTop: '1px solid var(--gray-200)', paddingTop: 14, marginBottom: 20 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--gray-600)', marginBottom: 8 }}>
              <span>Subtotal</span>
              <span>₡{subtotal.toLocaleString('es-CR')}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 600, marginBottom: 14, color: envio === 0 ? '#16a34a' : 'var(--black)' }}>
              <span>Envío</span>
              <span>{envio === 0 ? 'Gratis' : '₡' + envio.toLocaleString('es-CR')}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', borderTop: '1px solid var(--gray-200)', paddingTop: 12 }}>
              <span style={{ fontSize: 15, fontWeight: 600, color: 'var(--black)' }}>Total</span>
              <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, fontSize: 26, color: 'var(--black)', letterSpacing: '-0.02em' }}>
                ₡{total.toLocaleString('es-CR')}
              </span>
            </div>
          </div>

          <div style={{ fontSize: 12, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--black)', marginBottom: 12 }}>
            Método de pago
          </div>

          {ONVO_HABILITADO ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
              <div
                onClick={() => setMetodoPago('anticipado')}
                style={{ padding: '12px 14px', borderRadius: 8, border: `1.5px solid ${metodoPago === 'anticipado' ? 'var(--black)' : 'var(--gray-200)'}`, background: metodoPago === 'anticipado' ? '#fff' : 'var(--gray-100)', cursor: 'pointer' }}
              >
                <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--black)', marginBottom: 3 }}>Transferencia bancaria</div>
                <div style={{ fontSize: 11, color: 'var(--gray-600)' }}>Pagás antes de la entrega. Te enviamos los datos bancarios para completar la transferencia.</div>
              </div>
              <div
                onClick={() => setMetodoPago('onvo')}
                style={{ padding: '12px 14px', borderRadius: 8, border: `1.5px solid ${metodoPago === 'onvo' ? 'var(--black)' : 'var(--gray-200)'}`, background: metodoPago === 'onvo' ? '#fff' : 'var(--gray-100)', cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 3 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--black)' }}>Tarjeta de crédito o débito</div>
                  <CardBrands />
                </div>
                <div style={{ fontSize: 11, color: 'var(--gray-600)' }}>Pago seguro procesado por ONVO. Te redirigimos a su página para completar el pago.</div>
              </div>
            </div>
          ) : (
            <div style={{ padding: '12px 14px', borderRadius: 8, border: '1.5px solid var(--gray-200)', background: 'var(--gray-100)', marginBottom: 20 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--black)', marginBottom: 3 }}>Transferencia bancaria</div>
              <div style={{ fontSize: 11, color: 'var(--gray-600)' }}>Pagás antes de la entrega. Te enviamos los datos bancarios para completar la transferencia.</div>
            </div>
          )}

          {error && (
            <div role="alert" style={{ background: '#FEE2E2', border: '1px solid #FCA5A5', borderRadius: 6, padding: '10px 14px', fontSize: 13, color: '#991B1B', marginBottom: 16 }}>
              {error}
            </div>
          )}
          <button onClick={handleSubmit} disabled={cargando} className="store-action full">
            {cargando ? 'Procesando...' : metodoPago === 'onvo' ? 'Ir a pagar' : 'Confirmar pedido'}
          </button>

          <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, fontSize: 12, color: 'var(--gray-400)' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            Compra segura y protegida
          </div>
        </div>
      </div>
    </div>
  )
}
