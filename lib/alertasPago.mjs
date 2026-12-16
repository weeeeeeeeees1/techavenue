// Only pass a stored order number and a fixed reason. Never forward webhook bodies.
export async function alertaPago(motivo, numero, config = process.env, enviar = fetch, log = console.error) {
  const orden = /^TA-\d{8}-[A-F0-9]{10}$/.test(numero) ? numero : null
  const evento = { evento: 'onvo_conciliacion', motivo, orden }
  log(JSON.stringify(evento))
  if (!orden || !config.ONVO_ALERT_EMAIL || !config.RESEND_API_KEY) return
  try {
    const res = await enviar('https://api.resend.com/emails', {
      method: 'POST', signal: AbortSignal.timeout(2000), redirect: 'error',
      headers: {
        Authorization: 'Bearer ' + config.RESEND_API_KEY,
        'Content-Type': 'application/json',
        'Idempotency-Key': 'conciliacion-' + orden + '-' + motivo,
      },
      body: JSON.stringify({
        from: 'TechAvenue <ventas@techavenuecr.com>', to: [config.ONVO_ALERT_EMAIL],
        subject: 'Revisar pago ONVO ' + orden,
        text: 'Orden ' + orden + '. Motivo: ' + motivo + '. Verificá el pago con ONVO antes de liberar inventario o solicitar otro cobro.',
      }),
    })
    if (res.ok) return
  } catch { /* Keep provider errors and credentials out of logs. */ }
  log(JSON.stringify({ ...evento, evento: 'onvo_alerta_fallida' }))
}
