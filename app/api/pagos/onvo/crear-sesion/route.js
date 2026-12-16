import { alertaPago } from '@/lib/alertasPago.mjs'
import { recuperarCheckout, enlaceSeguro } from '@/lib/recuperacion.mjs'
import { referenciaCheckout, conflictoCheckout } from '@/lib/reservas.mjs'
export const dynamic = 'force-dynamic'

import { createClient } from '@supabase/supabase-js'
import { obtenerIp, rateLimit } from '@/lib/security'
import { generarNumeroOrden, validarDatosPedido } from '@/lib/pedidos'
import { recalcularPedido } from '@/lib/productos'
import { crearSesionCheckout } from '@/lib/onvo'

export async function POST(request) {
  try {
    if (!process.env.ONVO_SECRET_KEY) {
      return Response.json({ success: false, error: 'Pago con tarjeta no disponible por el momento' }, { status: 503 })
    }

    const ip = obtenerIp(request)
    if (!rateLimit(`onvo-sesion:${ip}`, { limite: 5, ventanaMs: 15 * 60 * 1000 })) {
      return Response.json({ success: false, error: 'Demasiados intentos. Intenta de nuevo más tarde.' }, { status: 429 })
    }

    const body = await request.json()
    const { nombre, apellido, provincia, canton, direccion, telefono, correo, notas, productos } = body

    const errorValidacion = validarDatosPedido(body)
    if (errorValidacion) {
      return Response.json({ success: false, ...errorValidacion }, { status: 400 })
    }
    if (!rateLimit(`onvo-sesion-correo:${correo.toLowerCase()}`, { limite: 5, ventanaMs: 60 * 60 * 1000 })) {
      return Response.json({ success: false, error: 'Ya se enviaron varios pedidos a este correo. Intenta más tarde.' }, { status: 429 })
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.SUPABASE_SECRET_KEY
    )

    const reserva = referenciaCheckout(body.intento)
    if (!reserva) {
      return Response.json({ success: false, error: 'Recargá la página para continuar con el pedido.' }, { status: 400 })
    }
    const anterior = await recuperarCheckout(supabase, reserva.checkout_intento, body, 'onvo')
    if (anterior) return anterior

    // Precios y total se recalculan en el servidor contra productos_catalogo: el carrito del
    // cliente solo elige qué productos y cuántas unidades, nunca el precio (el campo "precio"
    // que manda el navegador se puede manipular desde DevTools). El cobro sale de esto.
    const recalculo = await recalcularPedido(productos, body.total)
    if (!recalculo.ok) {
      return Response.json({
        success: false, error: recalculo.error, actualizados: recalculo.actualizados,
      }, { status: recalculo.actualizados ? 409 : 400 })
    }
    const { productos: productosReales, total } = recalculo

    const numeroOrden = generarNumeroOrden()
    const { error: supabaseError } = await supabase.from('pedidos').insert({
      ...reserva,
      numero_orden: numeroOrden,
      nombre,
      apellido,
      provincia,
      canton,
      direccion,
      telefono,
      correo,
      notas,
      productos: productosReales,
      total,
      metodo_pago: 'onvo',
      estado: 'pendiente_pago',
    })

    const conflicto = conflictoCheckout(supabaseError)
    if (conflicto) return conflicto
    if (supabaseError) {
      console.error('ONVO: fallo al guardar', supabaseError.code)
      return Response.json({ success: false, error: 'No se pudo procesar el pedido. Intenta de nuevo.' }, { status: 500 })
    }

    const origin = new URL(request.url).origin
    let sesion
    try {
      sesion = await crearSesionCheckout({
        lineItems: productosReales.map(p => ({
          quantity: p.cantidad,
          unitAmount: Math.round(p.precio * 100),
          currency: 'CRC',
          description: p.nombre.slice(0, 200),
        })),
        customerEmail: correo,
        redirectUrl: `${origin}/orden-confirmada?orden=${numeroOrden}`,
        cancelUrl: `${origin}/checkout?onvo_cancelado=1`,
        metadata: { numeroOrden, reserva: reserva.reserva_ref },
      })
    } catch {
      // Un fallo de transporte no prueba que el proveedor haya rechazado la sesión.
      console.error('ONVO: no se pudo confirmar la sesión de pago', numeroOrden)
    }
    let disponible = Boolean(sesion?.url)
    if (reserva.reserva_ref && disponible) {
      disponible = enlaceSeguro(sesion.url)
      if (disponible) {
        const { error } = await supabase.from('enlaces_checkout').insert({
          referencia: reserva.reserva_ref, url: sesion.url,
        })
        disponible = !error
      }
    }
    if (!disponible) {
      await alertaPago('enlace_no_confirmado', numeroOrden)
      return Response.json({
        success: false,
        numeroOrden,
        error: 'No se pudo confirmar el enlace de pago. Consultá la orden ' + numeroOrden + ' antes de volver a pagar.',
      }, { status: 502 })
    }
    return Response.json({ success: true, numeroOrden, url: sesion.url }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    console.error(error)
    return Response.json({ success: false, error: 'Error al procesar el pedido' }, { status: 500 })
  }
}
