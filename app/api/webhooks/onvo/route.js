import { alertaPago } from '@/lib/alertasPago.mjs'
import { firmaValida, coincidePago } from '@/lib/reservas.mjs'
export const dynamic = 'force-dynamic'

import { Resend } from 'resend'
import { createClient } from '@supabase/supabase-js'
import { compararSeguro } from '@/lib/adminAuth'
import { construirEmailAdmin, construirEmailCliente, destinatariosAdmin } from '@/lib/emailsPedido'

export async function POST(request) {
  try {
    const signature = request.headers.get('x-onvo-signature')
    const signed = signature !== null
    const raw = signed ? Buffer.from(await request.arrayBuffer()) : null
    const authorized = signed
      ? firmaValida(raw, signature, process.env.ONVO_SIGNING_SECRET)
      : process.env.ONVO_WEBHOOK_SECRET &&
        compararSeguro(request.headers.get('x-webhook-secret') || '', process.env.ONVO_WEBHOOK_SECRET)
    if (!authorized) return Response.json({ error: 'No autorizado' }, { status: 401 })

    const body = signed ? JSON.parse(raw.toString('utf8')) : await request.json()
    if (body.type !== (signed ? 'checkout_session.succeeded' : 'checkout-session.succeeded')) {
      return Response.json({ recibido: true })
    }

    const data = signed ? body.data?.object : body.data
    const numeroOrden = data?.metadata?.numeroOrden
    if (typeof numeroOrden !== 'string' || !numeroOrden) {
      await alertaPago('sin_referencia')
      if (signed) return Response.json({ error: 'Falta la referencia' }, { status: 422 })
      console.error('ONVO WEBHOOK: checkout-session.succeeded sin metadata.numeroOrden')
      return Response.json({ recibido: true })
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.SUPABASE_SECRET_KEY
    )

    const { data: pedido, error: buscarError } = await supabase
      .from('pedidos')
      .select('*')
      .eq('numero_orden', numeroOrden)
      .single()

    if (buscarError || !pedido) {
      await alertaPago('consulta_fallida')
      return Response.json({ error: 'Pedido no disponible' }, { status: 503 })
    }

    // Idempotente: si ya se procesó (webhook duplicado/reintento de ONVO), no reenviar correos.
    if (pedido.metodo_pago !== 'onvo' || pedido.estado !== 'pendiente_pago') {
      if (pedido.reserva_ref && (!signed || pedido.onvo_sesion !== data.id || !coincidePago(pedido, data))) {
        await alertaPago('pago_inesperado', pedido.numero_orden)
      }
      return Response.json({ recibido: true })
    }

    if (pedido.reserva_ref && (!signed || !coincidePago(pedido, data))) {
      await alertaPago('datos_inconsistentes', pedido.numero_orden)
      return Response.json({ error: 'Pago sin conciliar' }, { status: 409 })
    }

    const cambios = pedido.reserva_ref
      ? { estado: 'pago_verificado', onvo_sesion: data.id }
      : { estado: 'pago_verificado' }
    let query = supabase.from('pedidos').update(cambios)
      .eq('numero_orden', numeroOrden)
      .eq('metodo_pago', 'onvo')
      .eq('estado', 'pendiente_pago')
    if (pedido.reserva_ref) query = query.eq('reserva_ref', pedido.reserva_ref)
    const { data: actualizado, error: actualizarError } = await query
      .select('numero_orden')
      .maybeSingle()

    if (actualizarError) {
      await alertaPago('actualizacion_fallida', pedido.numero_orden)
      return Response.json({ error: 'Error al actualizar el pedido' }, { status: 500 })
    }

    // Solo la entrega que cambió el estado envía las notificaciones.
    if (!actualizado) return Response.json({ recibido: true })

    if (!process.env.RESEND_API_KEY) {
      console.error('ONVO WEBHOOK: RESEND_API_KEY no está configurada — pedido', pedido.numero_orden, 'quedó pago_verificado pero no se enviaron correos')
      return Response.json({ recibido: true })
    }

    const resend = new Resend(process.env.RESEND_API_KEY)
    const productos = Array.isArray(pedido.productos) ? pedido.productos : JSON.parse(pedido.productos)
    const pedidoEmail = {
      numeroOrden: pedido.numero_orden,
      nombre: pedido.nombre,
      apellido: pedido.apellido,
      provincia: pedido.provincia,
      canton: pedido.canton,
      direccion: pedido.direccion,
      telefono: pedido.telefono,
      correo: pedido.correo,
      notas: pedido.notas,
      productos,
      total: pedido.total,
      metodoPago: 'onvo',
    }

    const { error: errorAdmin } = await resend.emails.send({
      from: 'TechAvenue <ventas@techavenuecr.com>',
      to: destinatariosAdmin(),
      subject: `Nuevo pedido ${pedido.numero_orden} — ${pedido.nombre} ${pedido.apellido}`,
      html: construirEmailAdmin(pedidoEmail),
    })
    if (errorAdmin) console.error('ONVO WEBHOOK: Resend falló (admin) para', pedido.numero_orden)

    const { error: errorCliente } = await resend.emails.send({
      from: 'TechAvenue <ventas@techavenuecr.com>',
      to: pedido.correo,
      subject: `Confirmacion de tu pedido ${pedido.numero_orden} — TechAvenue`,
      html: construirEmailCliente(pedidoEmail),
    })
    if (errorCliente) console.error('ONVO WEBHOOK: Resend falló (cliente) para', pedido.numero_orden)

    if (!errorAdmin && !errorCliente) {
      console.log('ONVO WEBHOOK: correos enviados OK para', pedido.numero_orden)
    }

    return Response.json({ recibido: true })
  } catch (error) {
    console.error('ONVO WEBHOOK ERROR:', error)
    return Response.json({ error: 'Error al procesar el webhook' }, { status: 500 })
  }
}
