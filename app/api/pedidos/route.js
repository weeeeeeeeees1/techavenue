import { recuperarCheckout } from '@/lib/recuperacion.mjs'
import { referenciaCheckout, conflictoCheckout } from '@/lib/reservas.mjs'
export const dynamic = 'force-dynamic'

import { Resend } from 'resend'
import { createClient } from '@supabase/supabase-js'
import { obtenerIp, rateLimit } from '@/lib/security'
import { generarNumeroOrden, validarDatosPedido } from '@/lib/pedidos'
import { recalcularPedido } from '@/lib/productos'
import { construirEmailAdmin, construirEmailCliente, destinatariosAdmin } from '@/lib/emailsPedido'

export async function POST(request) {
  try {
    const ip = obtenerIp(request)
    if (!rateLimit(`pedidos:${ip}`, { limite: 5, ventanaMs: 15 * 60 * 1000 })) {
      return Response.json({ success: false, error: 'Demasiados pedidos enviados. Intenta de nuevo más tarde.' }, { status: 429 })
    }

    const body = await request.json()
    const { nombre, apellido, provincia, canton, direccion, telefono, correo, notas, productos } = body
    const metodoPago = 'anticipado'

    const errorValidacion = validarDatosPedido(body)
    if (errorValidacion) {
      return Response.json({ success: false, ...errorValidacion }, { status: 400 })
    }
    if (!rateLimit(`pedidos-correo:${correo.toLowerCase()}`, { limite: 5, ventanaMs: 60 * 60 * 1000 })) {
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
    const anterior = await recuperarCheckout(supabase, reserva.checkout_intento, body, metodoPago)
    if (anterior) return anterior

    // Precios y total se recalculan en el servidor contra productos_catalogo; nunca se confía
    // en el "precio"/"total" que manda el navegador (manipulable). Esto también es lo que se
    // muestra en el correo con los datos de transferencia, así que el monto siempre es el real.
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
      metodo_pago: metodoPago,
      estado: 'recibido',
    })

    const conflicto = conflictoCheckout(supabaseError)
    if (conflicto) return conflicto
    if (supabaseError) {
      console.error('PEDIDOS: fallo al guardar', supabaseError.code)
      return Response.json({ success: false, error: 'No se pudo procesar el pedido. Intenta de nuevo.' }, { status: 500 })
    }

    const pedido = { numeroOrden, nombre, apellido, provincia, canton, direccion, telefono, correo, notas, productos: productosReales, total, metodoPago }

    if (!process.env.RESEND_API_KEY) {
      console.error('PEDIDOS: RESEND_API_KEY no está configurada — pedido', numeroOrden, 'se guardó pero no se enviaron correos')
    } else {
      try {
        const resend = new Resend(process.env.RESEND_API_KEY)
        const { error: errorAdmin } = await resend.emails.send({
          from: 'TechAvenue <ventas@techavenuecr.com>',
          to: destinatariosAdmin(),
          subject: `Nuevo pedido ${numeroOrden} — ${nombre} ${apellido}`,
          html: construirEmailAdmin(pedido),
        })
        if (errorAdmin) console.error('PEDIDOS: Resend falló (admin) para', numeroOrden)

        const { error: errorCliente } = await resend.emails.send({
          from: 'TechAvenue <ventas@techavenuecr.com>',
          to: correo,
          subject: `Confirmacion de tu pedido ${numeroOrden} — TechAvenue`,
          html: construirEmailCliente(pedido),
        })
        if (errorCliente) console.error('PEDIDOS: Resend falló (cliente) para', numeroOrden)
      } catch {
        // El pedido ya existe. Un fallo del correo no debe provocar otro pedido.
        console.error('PEDIDOS: error enviando notificaciones para', numeroOrden)
      }
    }

    return Response.json({ success: true, numeroOrden, total })
  } catch (error) {
    console.error(error)
    return Response.json({ success: false, error: 'Error al procesar el pedido' }, { status: 500 })
  }
}
