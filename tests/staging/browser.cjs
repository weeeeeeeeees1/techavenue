// Run against a disposable local Next server on 43219 with NEXT_PUBLIC_ONVO_HABILITADO=true.
// Requires playwright-core on NODE_PATH and Chrome. All checkout API responses are fixtures.
const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const origin = 'http://127.0.0.1:43219'
const cart = [{ id: 1, cantidad: 1, precio: 100, nombre: 'Fixture', stock: 1 }]

async function scenario(browser, mode) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' })
  page.setDefaultTimeout(12000)
  const card = mode !== 'transfer'
  const attempts = []
  const order = 'TA-20261216-0123456789'
  await page.addInitScript(({ cart, mode }) => {
    if (location.search === '?seed=1' && !localStorage.getItem('carrito')) localStorage.setItem('carrito', JSON.stringify(cart))
    if (mode === 'blocked') Object.defineProperty(window, 'sessionStorage', {
      get() { throw new DOMException('blocked', 'SecurityError') },
    })
  }, { cart, mode })
  await page.route('**/*', route => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.origin !== origin) return route.abort()
    if (url.pathname === '/hosted-fixture') return route.fulfill({ body: 'fixture' })
    if (url.pathname === '/api/estado-pedido') return route.fulfill({ json: { pedido: {
      nombre: 'Test', total: 100, estado: card ? 'pago_verificado' : 'recibido',
      metodo_pago: card ? 'onvo' : 'anticipado',
    } } })
    if (url.pathname === (card ? '/api/pagos/onvo/crear-sesion' : '/api/pedidos')) {
      attempts.push(req.postDataJSON().intento)
      if (mode === 'blocked') return route.fulfill({ status: 400, json: { error: 'Sin intento' } })
      if (attempts.length === 1) return route.abort()
      return route.fulfill({ json: { success: true, numeroOrden: order,
        confirmado: mode === 'paid', url: origin + '/hosted-fixture' } })
    }
    if (url.pathname.startsWith('/api/')) return route.abort()
    return route.continue()
  })
  async function submit() {
    const inputs = page.locator('.checkout-grid input')
    const values = ['Test', 'Local', 'Central', 'Casa', '88888888', 'test@example.org']
    for (const [i, value] of values.entries()) await inputs.nth(i).fill(value)
    await page.locator('.checkout-grid select').selectOption({ index: 1 })
    if (card) await page.getByText('Tarjeta de crédito o débito', { exact: true }).click()
    await page.getByRole('button', { name: card ? 'Ir a pagar' : 'Confirmar pedido' }).click()
  }
  await page.goto(origin + '/checkout?seed=1', { timeout: 60000 })
  await submit()
  if (mode === 'blocked') {
    await page.getByText('Sin intento').waitFor()
    assert.deepEqual(attempts, [undefined])
  } else {
    await page.getByText(/No pudimos confirmar el pedido/).waitFor()
    await page.goto(origin + '/checkout')
    await submit()
    const hosted = mode === 'resume'
    await page.waitForURL(origin + (hosted ? '/hosted-fixture' : '/orden-confirmada?orden=' + order))
    assert.match(attempts[0], /^[a-f0-9-]{36}$/)
    assert.deepEqual(attempts, [attempts[0], attempts[0]])
    if (!hosted) await page.waitForFunction(() => !sessionStorage.getItem('checkout:[[1,1]]'))
    else assert.equal(await page.evaluate(() => sessionStorage.getItem('checkout:[[1,1]]')), attempts[0])
  }
  await page.close()
  console.log(mode, 'passed')
}

async function run() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    for (const mode of ['resume', 'paid', 'transfer', 'blocked']) await scenario(browser, mode)
  } finally { await browser.close() }
}
run().catch(error => { console.error(error); process.exitCode = 1 })
