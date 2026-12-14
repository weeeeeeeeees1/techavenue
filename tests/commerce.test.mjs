import test from 'node:test'
import assert from 'node:assert/strict'
import { calcularLineas, estadoConfirmacion } from '../lib/checkout.mjs'
import { actualizarCatalogoCache } from '../lib/divia.js'

const row = { id: 1, nombre: 'Demo', precio: 12500, stock: 2 }
const line = { id: 1, precio: 12500, cantidad: 1 }

test('combine duplicate IDs before checking inventory and use server amounts', () => {
  const result = calcularLineas([line, line], [row], 25000)
  assert.equal(result.ok, true)
  assert.equal(result.productos.length, 1)
  assert.equal(result.productos[0].cantidad, 2)
  assert.equal(result.total, 25000)
  assert.equal(calcularLineas([line, line, line], [row], 37500).ok, false)
})

test('reject missing products, zero stock and invalid quantities', () => {
  assert.equal(calcularLineas([line], [], 12500).ok, false)
  assert.equal(calcularLineas([line], [{ ...row, stock: 0 }], 12500).ok, false)
  for (const cantidad of [0, -1, 0.5, Infinity, NaN, '1']) {
    assert.equal(calcularLineas([{ ...line, cantidad }], [row], 12500).ok, false)
  }
})

test('require another confirmation after a unit price or total changes', () => {
  for (const [precio, total] of [[12000, 12000], [12000, 12500], [12500, 12000]]) {
    const result = calcularLineas([{ ...line, precio }], [row], total)
    assert.equal(result.ok, false)
    assert.equal(result.actualizados[0].precio, 12500)
  }
})

test('only explicitly verified payments show success', () => {
  const card = { metodo_pago: 'onvo', total: 12500 }
  assert.equal(estadoConfirmacion({ ...card, estado: 'pago_verificado' }), 'pagado')
  assert.equal(estadoConfirmacion({ ...card, estado: 'pendiente_pago' }), 'pendiente')
  for (const estado of ['recibido', 'preparando', 'cancelado', 'desconocido']) {
    assert.equal(estadoConfirmacion({ ...card, estado }), 'consultar')
  }
  assert.equal(estadoConfirmacion({ ...card, metodo_pago: 'anticipado', estado: 'recibido' }), 'transferencia')
  assert.equal(estadoConfirmacion(null), 'consultar')
})

function fixture(t, pages, fail = false, count = 1) {
  const writes = []
  const original = globalThis.fetch
  t.after(() => { globalThis.fetch = original })
  globalThis.fetch = async () => Response.json(pages.shift())
  const db = {
    from(table) {
      return {
        select: () => ({ count, eq: () => ({ single: () => ({
          data: { datos: { access_token: 'fixture', expires_at: Date.now() + 172800000 } },
        }) }) }),
        upsert: () => {
          writes.push(table)
          return { error: fail ? new Error('fixture') : null }
        },
        delete: () => ({ lt: () => { writes.push('prune'); return {} } }),
      }
    },
  }
  return { db, writes }
}

const feed = { id: 1, nombre: 'Monitor Demo', Total: 12500, stock: 1 }
for (const [name, pages] of Object.entries({
  empty: [{ pages: 1, data: [] }],
  missing: [{ pages: 2, data: [feed] }, {}],
  invalid: [{ pages: 1, data: [{ ...feed, Total: 0 }] }],
  repeated: [{ pages: 2, data: [feed] }, { pages: 2, data: [feed] }],
})) {
  test('do not publish or prune: ' + name + ' feed', async t => {
    const { db, writes } = fixture(t, pages)
    await assert.rejects(actualizarCatalogoCache(db))
    assert.deepEqual(writes, [])
  })
}

test('do not announce a failed table sync as a successful refresh', async t => {
  const { db, writes } = fixture(t, [{ pages: 1, data: [feed] }], true)
  await assert.rejects(actualizarCatalogoCache(db))
  assert.deepEqual(writes, ['productos_catalogo'])
})

test('publish a valid generation after syncing its rows', async t => {
  const { db, writes } = fixture(t, [{ pages: 1, data: [feed] }])
  const result = await actualizarCatalogoCache(db)
  assert.equal(result.productos, 1)
  assert.deepEqual(writes, ['productos_catalogo', 'prune', 'cache_catalogo_externo'])
})

test('hold a large unexpected drop before the first write', async t => {
  const { db, writes } = fixture(t, [{ pages: 1, data: [feed] }], false, 2)
  await assert.rejects(actualizarCatalogoCache(db), /mitad/)
  assert.deepEqual(writes, [])
})

test('accept a complete paginated feed without pruning between pages', async t => {
  const { db, writes } = fixture(t, [
    { pages: 2, data: [feed] },
    { pages: 2, data: [{ ...feed, id: 2 }] },
  ])
  const result = await actualizarCatalogoCache(db)
  assert.equal(result.productos, 2)
  assert.deepEqual(writes, ['productos_catalogo', 'prune', 'cache_catalogo_externo'])
})
