import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { verificar } from './staging/onvo-sandbox.mjs'

test('offline sandbox receipt requires signed bytes and independent order facts', () => {
  const raw = Buffer.from(JSON.stringify({ type: 'checkout_session.succeeded', livemode: false,
    data: { object: { id: 'cs', currency: 'CRC', amount: 1000,
      metadata: { numeroOrden: 'fixture', reserva: 'ref' } } } }))
  const t = Math.floor(Date.now()/1000)
  const digest = createHmac('sha256','fixture').update(t + '.').update(raw).digest('hex')
  const env = { ONVO_SANDBOX_SIGNATURE: 't=' + t + ',v1=' + digest,
    ONVO_SANDBOX_SIGNING_SECRET: 'fixture', ONVO_SANDBOX_ORDER: 'fixture',
    ONVO_SANDBOX_TOTAL_CRC: '10', ONVO_SANDBOX_SESSION: 'cs', ONVO_SANDBOX_RESERVATION: 'ref',
    ONVO_SANDBOX_HOSTED_URL: 'https://checkout.onvopay.com/test' }
  assert.ok(verificar(raw, env))
  assert.ok(!verificar(Buffer.concat([raw, Buffer.from(' ')]), env))
  for (const key of Object.keys(env)) assert.ok(!verificar(raw, { ...env, [key]: 'wrong' }))
})
