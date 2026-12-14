// Las solicitudes del panel se cancelan al cerrar la sesión. No reintentar escrituras.
export async function solicitarAdmin(ruta, { method = 'GET', body, token, sesion, alVencer, espera }) {
  const controller = new AbortController()
  const cancelar = () => controller.abort()
  if (sesion?.aborted) throw new Error('Sesión cerrada')
  sesion?.addEventListener('abort', cancelar, { once: true })
  const timer = setTimeout(cancelar, espera ?? (ruta === 'admin/invalidar-catalogo' ? 155000 : 20000))
  try {
    const headers = {}
    if (token) headers.Authorization = 'Bearer ' + token
    if (body) headers['Content-Type'] = 'application/json'
    const res = await fetch('/api/' + ruta, {
      method, headers, body: JSON.stringify(body), cache: 'no-store', signal: controller.signal,
    })
    if (controller.signal.aborted) throw new Error('Solicitud cancelada')
    if (res.status === 401 && token) alVencer()
    if (!res.ok) {
      const error = new Error('Operación no confirmada')
      error.status = res.status
      throw error
    }
    const data = await res.json()
    if (controller.signal.aborted || !data || data.success === false) throw new Error('Respuesta no válida')
    return data
  } finally {
    clearTimeout(timer)
    sesion?.removeEventListener('abort', cancelar)
  }
}
