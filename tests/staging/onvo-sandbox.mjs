// Offline check only. Pipe the exact sandbox webhook bytes on stdin within
// five minutes. Supply ONVO_SANDBOX_* values through a private environment.
// ORDER, RESERVATION, TOTAL_CRC and SESSION must come from independent records.
// SIGNATURE is the x-onvo-signature header. SIGNING_SECRET is sandbox-only.
import { firmaValida, coincidePago } from '../../lib/reservas.mjs'
import { enlaceSeguro } from '../../lib/recuperacion.mjs'
import { pathToFileURL } from 'node:url'

export function verificar(raw, env) {
  const get = key => env['ONVO_SANDBOX_' + key]
  if (!firmaValida(raw, get('SIGNATURE'), get('SIGNING_SECRET'))) return false
  let event
  try { event = JSON.parse(raw.toString('utf8')) } catch { return false }
  const session = event?.data?.object
  const pedido = {
    numero_orden: get('ORDER'), reserva_ref: get('RESERVATION'), total: Number(get('TOTAL_CRC')),
  }
  return Boolean(pedido.numero_orden && pedido.reserva_ref && get('SESSION') &&
    event?.type === 'checkout_session.succeeded' && event.livemode !== true &&
    session?.livemode !== true && session?.id === get('SESSION') &&
    enlaceSeguro(get('HOSTED_URL')) && coincidePago(pedido, session))
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  if (verificar(Buffer.concat(chunks), process.env)) {
    console.log('Signature and expected checkout fields matched. Verify sandbox mode and settlement independently.')
  } else {
    console.error('Sandbox check failed. Review configuration, event freshness and expected fields privately.')
    process.exitCode = 1
  }
}
