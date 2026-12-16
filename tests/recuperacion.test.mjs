import test from 'node:test'
import assert from 'node:assert/strict'
import { recuperarCheckout } from '../lib/recuperacion.mjs'

const body = {
  correo: 'test@example.org', direccion: 'Casa 1', total: 20,
  productos: [{ id: 1, precio: 10, cantidad: 2 }],
}
const url = 'https://checkout.onvopay.com/test'
const pedido = {
  ...body, numero_orden: 'TA-123', metodo_pago: 'onvo', estado: 'pendiente_pago',
  reservas_checkout: [{ producto: 1, cantidad: 2, liberada: null }],
  enlaces_checkout: { url, creada: new Date().toISOString() },
}
function consultar(data, datos = body, metodo = 'onvo', error = null) {
  const db = {
    from(table) { assert.equal(table, 'pedidos'); return this },
    select() { return this },
    eq(key, value) {
      assert.equal(key, 'checkout_intento')
      assert.equal(value, 'attempt')
      return this
    },
    maybeSingle() { return { data, error } },
  }
  return recuperarCheckout(db, 'attempt', datos, metodo)
}

test('only a new or disabled attempt falls through to order creation', async () => {
  assert.equal(await recuperarCheckout(null, undefined), null)
  assert.equal(await consultar(null), null)
  await assert.rejects(consultar(null, body, 'onvo', {}))
})

test('retry returns the saved link, or confirmation after settlement', async () => {
  const response = await consultar(pedido)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await response.json(), { success: true, numeroOrden: 'TA-123', total: 20, url })
  const paid = await consultar({ ...pedido, estado: 'pago_verificado' })
  assert.deepEqual(await paid.json(), { success: true, numeroOrden: 'TA-123', total: 20, confirmado: true })
  const transfer = await consultar({ ...pedido, metodo_pago: 'anticipado', estado: 'recibido' }, body, 'anticipado')
  assert.deepEqual(await transfer.json(), { success: true, numeroOrden: 'TA-123', total: 20 })
})

test('changed details do not disclose the order or payment link', async () => {
  for (const change of [{ correo: 'other@example.org' }, { direccion: 'Casa 2' }, { total: 10 },
    { productos: [{ id: 2, cantidad: 2, precio: 10 }] }]) {
    const res = await consultar(pedido, { ...body, ...change })
    assert.equal(res.status, 409)
    assert.doesNotMatch(await res.text(), /TA-123|https/)
  }
  assert.equal((await consultar(pedido, body, 'anticipado')).status, 409)
})

test('no second charge path for unresolved, released, stale or unsafe links', async () => {
  for (const change of [
    { reservas_checkout: [] }, { reservas_checkout: [{ ...pedido.reservas_checkout[0], liberada: 'today' }] },
    { estado: 'cancelado' }, { onvo_sesion: 'cs' }, { enlaces_checkout: null },
    { enlaces_checkout: { url, creada: new Date(Date.now() - 901000).toISOString() } },
    { enlaces_checkout: { ...pedido.enlaces_checkout, url: 'https://onvopay.com.example.org' } },
  ]) {
    const res = await consultar({ ...pedido, ...change })
    assert.equal(res.status, 409)
    assert.doesNotMatch(await res.text(), /https/)
  }
})
