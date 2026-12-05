export const dynamic = 'force-dynamic'
import { createClient } from '@supabase/supabase-js'
import { verificarTokenAdmin as isAdmin } from '@/lib/adminAuth'

function getSupabase() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY)
}

export async function GET() {
  const supabase = getSupabase()
  const { data: lista } = await supabase
    .from('promociones')
    .select('*')
    .order('orden', { ascending: true })

  return Response.json({ lista: lista || [] })
}

export async function POST(request) {
  if (!isAdmin(request)) return Response.json({ error: 'No autorizado' }, { status: 401 })
  const supabase = getSupabase()
  try {
    const { sku } = await request.json()
    if (!sku || typeof sku !== 'string') return Response.json({ success: false, error: 'SKU inválido' }, { status: 400 })
    const { error } = await supabase.from('promociones').insert({ sku: sku.trim() })
    if (error) { console.error('promociones DB:', error.message); return Response.json({ success: false, error: 'No se pudo completar la operación.' }, { status: 500 }) }
    return Response.json({ success: true })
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
    const { error } = await supabase.from('promociones').delete().eq('id', id)
    if (error) { console.error('promociones DB:', error.message); return Response.json({ success: false, error: 'No se pudo completar la operación.' }, { status: 500 }) }
    return Response.json({ success: true })
  } catch (error) {
    console.error('promociones:', error)
    return Response.json({ success: false, error: 'Error en la solicitud.' }, { status: 500 })
  }
}
