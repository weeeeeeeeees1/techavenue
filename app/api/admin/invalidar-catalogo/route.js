// Traer el catálogo completo de Divia paginado toma ~100s; dejamos margen.
export const maxDuration = 150

import { createClient } from '@supabase/supabase-js'
import { actualizarCatalogoCache } from '@/lib/divia'
import { verificarTokenAdmin } from '@/lib/adminAuth'

function getSupabase() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SECRET_KEY
  )
}

export async function POST(request) {
  if (!verificarTokenAdmin(request)) {
    return Response.json({ error: 'No autorizado' }, { status: 401 })
  }

  const supabase = getSupabase()

  try {
    const { productos, actualizado_en } = await actualizarCatalogoCache(supabase)
    return Response.json({
      ok: true,
      productos,
      actualizado_en,
      mensaje: `Catálogo actualizado: ${productos} productos cargados directamente de Divia.`,
    })
  } catch (err) {
    return Response.json({
      ok: false,
      error: err.message,
      mensaje: 'No se pudo completar la actualización. Revisá el catálogo antes de reintentar.',
    }, { status: 502 })
  }
}
