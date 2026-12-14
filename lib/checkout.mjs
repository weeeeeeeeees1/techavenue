// Shared by transfer and hosted checkout. No order is created for a stale quote.
export function calcularLineas(lineas, catalogo, totalAceptado) {
  const porId = new Map(catalogo.map(p => [Number(p.id), p]))
  const carrito = new Map()
  let precioCambio = false
  for (const linea of lineas) {
    const id = Number(linea?.id)
    const real = porId.get(id)
    if (!Number.isSafeInteger(id) || !real || !Number.isSafeInteger(real.precio) || real.precio <= 0) {
      return { ok: false, error: 'Un producto no está disponible. Revisá tu carrito.' }
    }
    if (!Number.isSafeInteger(linea.cantidad) || linea.cantidad < 1) {
      return { ok: false, error: 'Cantidad inválida. Revisá tu carrito.' }
    }
    const cantidad = (carrito.get(id)?.cantidad ?? 0) + linea.cantidad
    if (!Number.isSafeInteger(real.stock) || cantidad > real.stock) {
      return { ok: false, error: 'Stock insuficiente para ' + real.nombre + '. Ajustá la cantidad en tu carrito.' }
    }
    if (linea.precio !== real.precio) precioCambio = true
    const { sku, nombre, marca, imagen, precio } = real
    carrito.set(id, { id, sku, nombre, marca, imagen, precio, cantidad })
  }

  const productos = [...carrito.values()]
  const total = productos.reduce((sum, p) => sum + p.precio * p.cantidad, 0)
  if (!Number.isSafeInteger(total * 100) || total <= 0) {
    return { ok: false, error: 'Total inválido.' }
  }
  if (precioCambio || total !== totalAceptado) {
    return {
      ok: false,
      error: 'El precio cambió. Revisá el nuevo total y volvé a confirmar el pedido.',
      actualizados: productos.map(p => ({ ...p, stock: porId.get(p.id).stock })),
    }
  }
  return { ok: true, productos, total }
}

export function estadoConfirmacion(pedido) {
  if (!pedido || !Number.isSafeInteger(pedido.total) || pedido.total <= 0) return 'consultar'
  if (pedido.metodo_pago === 'anticipado' && pedido.estado === 'recibido') return 'transferencia'
  if (pedido.estado === 'pago_verificado') return 'pagado'
  if (pedido.metodo_pago === 'onvo' && pedido.estado === 'pendiente_pago') return 'pendiente'
  return 'consultar'
}
