import { calcularLineas } from './checkout.mjs'

export function enlaceSeguro(value) {
  if (typeof value !== 'string' || !URL.canParse(value)) return false
  const url = new URL(value)
  return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
    (url.hostname === 'onvopay.com' || url.hostname.endsWith('.onvopay.com'))
}

const conflicto = error => Response.json({ success: false, error }, { status: 409 })

export async function recuperarCheckout(db, intento, body, metodo) {
  if (!intento) return null
  const { data: pedido, error } = await db.from('pedidos')
    .select('numero_orden,metodo_pago,estado,onvo_sesion,nombre,apellido,correo,telefono,provincia,canton,direccion,notas,total,productos,reservas_checkout(producto,cantidad,liberada),enlaces_checkout(url,creada)')
    .eq('checkout_intento', intento).maybeSingle()
  if (error) throw new Error('No se pudo consultar el intento de compra')
  if (!pedido) return null

  // Compare with the accepted quote even if the supplier has refreshed stock.
  const campos = ['nombre','apellido','correo','telefono','provincia','canton','direccion','notas']
  const originales = pedido.productos.map(p => ({ ...p, stock: p.cantidad }))
  const lineas = calcularLineas(body.productos, originales, body.total)
  if (metodo !== pedido.metodo_pago || campos.some(k => (pedido[k] ?? '') !== (body[k] ?? '')) ||
      !lineas.ok || lineas.total !== pedido.total) {
    return conflicto('Ya existe un pedido con otros datos. Usá los datos y el método de pago originales o consultá con la tienda.')
  }

  const numeroOrden = pedido.numero_orden
  const respuesta = { success: true, numeroOrden, total: pedido.total }
  if (pedido.estado === 'pago_verificado') return Response.json({ ...respuesta, confirmado: true })
  const revisar = () => conflicto('Consultá la orden ' + numeroOrden + ' con la tienda antes de volver a pagar.')
  const reservas = pedido.reservas_checkout
  if (reservas.length !== originales.length || !originales.every(p =>
    reservas.some(r => r.producto === p.id && r.cantidad === p.cantidad && r.liberada === null)
  )) return revisar()
  if (metodo === 'anticipado' && pedido.estado === 'recibido') return Response.json(respuesta)
  const enlace = pedido.enlaces_checkout
  const edad = Date.now() - Date.parse(enlace?.creada)
  if (metodo !== 'onvo' || pedido.estado !== 'pendiente_pago' || pedido.onvo_sesion ||
      !(edad >= 0 && edad < 15 * 60 * 1000) || !enlaceSeguro(enlace?.url)) return revisar()
  return Response.json({ ...respuesta, url: enlace.url }, { headers: { 'Cache-Control': 'no-store' } })
}
