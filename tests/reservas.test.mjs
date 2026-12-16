import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { referenciaCheckout, conflictoCheckout, firmaValida, coincidePago } from '../lib/reservas.mjs'

test('ONVO verifies exact bytes, rotation and freshness', () => {
  const raw = Buffer.from('{ "precio": 123 }')
  const digest = createHmac('sha256', 'fixture').update('1000.').update(raw).digest('hex')
  const header = 't=1000, v1=bad, v1=' + digest
  assert.ok(firmaValida(raw, header, 'fixture', 1000000))
  assert.ok(!firmaValida(raw, header, 'other', 1000000))
  assert.ok(!firmaValida(raw, header, 'fixture', 1301000))
  assert.ok(!firmaValida(raw, header, 'fixture', 699000))
  assert.ok(!firmaValida(Buffer.from('{"precio":123}'), header, 'fixture', 1000000))
})

test('payment requires the same order, reservation, currency and exact minor units', () => {
  const order = { numero_orden: 'A', reserva_ref: 'R', total: 150 }
  const payment = { id: 'cs_1', metadata: { numeroOrden: 'A', reserva: 'R' }, amount: 15000, currency: 'CRC' }
  assert.ok(coincidePago(order, payment))
  for (const change of [{ id: '' }, { amount: 150 }, { currency: 'USD' },
    { metadata: { numeroOrden: 'B', reserva: 'R' } }, { metadata: { numeroOrden: 'A' } }]) {
    assert.ok(!coincidePago(order, { ...payment, ...change }))
  }
})

test('staged checkout requires a UUID and keeps the provider reference independent', t => {
  const original = { ...process.env }
  t.after(() => { process.env = original })
  delete process.env.CHECKOUT_RESERVAS
  assert.deepEqual(referenciaCheckout(), {})
  process.env.CHECKOUT_RESERVAS = '1'
  process.env.ONVO_SIGNING_SECRET = 'fixture'
  assert.equal(referenciaCheckout('bad'), null)
  const intento = crypto.randomUUID()
  const ref = referenciaCheckout(intento)
  assert.equal(ref.checkout_intento, intento)
  assert.notEqual(ref.reserva_ref, intento)
  assert.equal(conflictoCheckout({ code:'23505', message:'pedidos_checkout_intento_key' }).status, 409)
  assert.equal(conflictoCheckout({ code:'23505', message:'other' }), null)
})
