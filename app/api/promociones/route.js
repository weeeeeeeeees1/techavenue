export const dynamic = 'force-dynamic'
import { createClient } from '@supabase/supabase-js'
import { verificarTokenAdmin as isAdmin } from '@/lib/adminAuth'

function getSupabase() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY)
}

export async function GET() {
  const supabase = getSupabase()
  const { data: lista, error } = await supabase
    .from('promociones')
    .select('*')
    .order('orden', { ascending: true })

  if (error || !Array.isArray(lista)) {
    return Response.json({ error: 'No se pudo cargar la colección.' }, { status: 503 })
  }
  return Response.json({ lista })
}

export async function POST(request) {
  if (!isAdmin(request)) return Response.json({ error: 'No autorizado' }, { status: 401 })
  const supabase = getSupabase()
  try {
    const { sku } = await request.json()
    if (typeof sku !== 'string' || !sku.trim()) return Response.json({ success: false, error: 'SKU inválido' }, { status: 400 })
    const { data: item, error } = await supabase.from('promociones').insert({ sku: sku.trim() }).select('id, sku').single()
    if (error) { console.error('promociones DB:', error.message); return Response.json({ success: false, error: 'No se pudo completar la operación.' }, { status: 500 }) }
    if (!item) return Response.json({ success: false, error: 'Registro no encontrado.' }, { status: 404 })
    return Response.json({ success: true, item })
  } catch (error) {
    console.error('promociones:', error)
    return Response.json({ success: false, error: 'Error en la solicitud.' }, { status: 500 })
  }
}

export async function DELETE(request) {
  if (!isAdmin(request)) return Response.json({ error: 'No autorizado' }, { status: 401 })
  const supabase = getSupabase()
  try {
    const { id } = await request.json()
    if (!id) return Response.json({ success: false, error: 'ID requerido' }, { status: 400 })
    const { data: item, error } = await supabase.from('promociones').delete().eq('id', id).select('id').maybeSingle()
    if (error) { console.error('promociones DB:', error.message); return Response.json({ success: false, error: 'No se pudo completar la operación.' }, { status: 500 }) }
    if (!item) return Response.json({ success: false, error: 'Registro no encontrado.' }, { status: 404 })
    return Response.json({ success: true, item })
  } catch (error) {
    console.error('promociones:', error)
    return Response.json({ success: false, error: 'Error en la solicitud.' }, { status: 500 })
  }
}
