import { createHmac, timingSafeEqual, randomUUID } from 'node:crypto'

export function referenciaCheckout(intento) {
  if (process.env.CHECKOUT_RESERVAS !== '1') return {}
  if (!process.env.ONVO_SIGNING_SECRET) throw new Error('Falta configurar la firma ONVO')
  if (typeof intento !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(intento)) return null
  return { reserva_ref: randomUUID(), checkout_intento: intento }
}

export function conflictoCheckout(error) {
  if (error?.code === '23505' && error.message?.includes('pedidos_checkout_intento_key')) {
    return Response.json({
      success: false,
      error: 'Ya recibimos este pedido. Consultá su estado con la tienda antes de volver a pagar.',
    }, { status: 409 })
  }
  if (error?.code === 'PT409') {
    return Response.json({ success: false, error: 'Cambió la disponibilidad o el precio. Revisá tu carrito.' }, { status: 409 })
  }
  return null
}

export function firmaValida(raw, header, secret, now = Date.now()) {
  if (!secret || !header) return false
  const parts = header.split(',').map(part => part.trim())
  const times = parts.filter(part => /^t=\d+$/.test(part))
  if (times.length !== 1) return false
  const t = times[0].slice(2)
  if (Math.abs(Math.floor(now / 1000) - Number(t)) > 300) return false
  const expected = createHmac('sha256', secret).update(t + '.').update(raw).digest()
  return parts.some(part => /^v1=[\da-f]{64}$/i.test(part) &&
    timingSafeEqual(expected, Buffer.from(part.slice(3), 'hex')))
}

// Staging contract. Confirm field names and minor units with a signed sandbox fixture.
export function coincidePago(pedido, sesion) {
  const amount = pedido.total * 100
  return Boolean(pedido.reserva_ref && sesion?.metadata?.reserva === pedido.reserva_ref &&
    sesion.metadata.numeroOrden === pedido.numero_orden &&
    typeof sesion.id === 'string' && /^[a-zA-Z0-9_-]{1,200}$/.test(sesion.id) &&
    sesion.currency === 'CRC' && Number.isSafeInteger(amount) && amount > 0 &&
    sesion.amount === amount)
}
