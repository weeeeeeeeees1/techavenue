import test from 'node:test'
import assert from 'node:assert/strict'
import { alertaPago } from '../lib/alertasPago.mjs'

test('payment alerts are opt-in, bounded, repeatable and redact provider failures', async () => {
  const config = { ONVO_ALERT_EMAIL: 'ops@example.org', RESEND_API_KEY: 'test-only' }
  const logs = [], requests = []
  const log = value => logs.push(JSON.parse(value))
  const enviar = async (_, req) => {
    requests.push(req)
    if (requests.length === 2) throw new Error('private')
    return { ok: true }
  }
  const orden = 'TA-20261216-0123456789'
  for (const [id, env] of [[orden, {}], ['private', config], [orden, config], [orden, config]]) {
    await alertaPago('actualizacion_fallida', id, env, enviar, log)
  }
  assert.equal(requests.length, 2)
  assert.ok(requests[0].signal instanceof AbortSignal)
  assert.equal(requests[0].headers['Idempotency-Key'], 'conciliacion-' + orden + '-actualizacion_fallida')
  assert.equal(requests[0].body, requests[1].body)
  assert.equal(logs.at(-1).evento, 'onvo_alerta_fallida')
  assert.doesNotMatch(JSON.stringify(logs), /private|test-only|example.org/)
})
