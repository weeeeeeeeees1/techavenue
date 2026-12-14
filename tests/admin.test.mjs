import test from 'node:test'
import assert from 'node:assert/strict'
import { solicitarAdmin } from '../app/admin/solicitar.mjs'

test('do not silently retry failed writes or accept a negative acknowledgment', async t => {
  const send = t.mock.method(globalThis, 'fetch', async () => Response.json({}, { status: 503 }))
  await assert.rejects(solicitarAdmin('destacados', { method: 'POST', body: { sku: 'demo' } }), { status: 503 })
  assert.equal(send.mock.callCount(), 1)
  send.mock.mockImplementation(async () => Response.json({ success: false }))
  await assert.rejects(solicitarAdmin('destacados', { method: 'DELETE' }))
})

test('expire authenticated sessions only on 401, not throttling or failed login', async t => {
  let expired = 0
  const alVencer = () => { expired++ }
  const options = { token: 'fixture', alVencer }
  const send = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 401 }))
  await assert.rejects(solicitarAdmin('auth/login', { alVencer }), { status: 401 })
  assert.equal(expired, 0)
  await assert.rejects(solicitarAdmin('admin/pedidos', options), { status: 401 })
  send.mock.mockImplementation(async () => new Response(null, { status: 429 }))
  await assert.rejects(solicitarAdmin('admin/pedidos', options), { status: 429 })
  assert.equal(expired, 1)
})

test('reject late responses after logout and cancel stalled requests', async t => {
  const session = new AbortController()
  const send = t.mock.method(globalThis, 'fetch', async () => {
    session.abort()
    return Response.json({ success: true })
  })
  await assert.rejects(solicitarAdmin('admin/pedidos', { sesion: session.signal }))
  send.mock.mockImplementation((_, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error('timeout')))
  }))
  await assert.rejects(solicitarAdmin('admin/pedidos', { espera: 5 }), /timeout/)
})

test('retain database identity and prevent caching admin reads', async t => {
  const item = { id: 741, sku: 'DEMO' }
  const send = t.mock.method(globalThis, 'fetch', async () => Response.json({ success: true, item }))
  const data = await solicitarAdmin('novedades', { method: 'POST', body: { sku: item.sku } })
  assert.deepEqual(data.item, item)
  assert.equal(send.mock.calls[0].arguments[1].cache, 'no-store')
})
