import { createClient } from '@supabase/supabase-js'

// Acceso a datos del catálogo DESDE EL SERVIDOR (tabla productos_catalogo, poblada por la
// ingesta de Divia en lib/divia.js). Siempre con el service role: estas funciones solo
// corren en rutas/páginas de servidor, nunca en el cliente.
//
// Fase 2 del rediseño del catálogo: reemplaza el filtrado/paginado en el navegador sobre
// el blob de 9 MB por consultas indexadas en Postgres. Todavía ninguna página las usa —
// eso llega en la Fase 3.

function getSupabase() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY)
}

const COLUMNAS =
  'id, sku, part_number, nombre, detalle, marca, precio, precio_original, stock, imagen, en_oferta, categoria, subcategoria, tipo_periferico, slug'

// Periféricos filtran la subcategoría por tipo_periferico; el resto por subcategoria
// (mismo criterio que usaba el filtrado en el cliente).
function campoSub(categoria) {
  return categoria === 'perifericos' ? 'tipo_periferico' : 'subcategoria'
}

// Un producto por su id. La URL es /producto/<slug>-<id> y se resuelve por el id final.
export async function getProducto(id) {
  const idNum = Number(id)
  if (!Number.isFinite(idNum)) return null
  const { data, error } = await getSupabase()
    .from('productos_catalogo')
    .select(COLUMNAS)
    .eq('id', idNum)
    .maybeSingle()
  if (error) {
    console.error('getProducto:', error.message)
    return null
  }
  return data
}

// Listado de una categoría con filtros, orden y paginación resueltos en el servidor.
// Devuelve { productos, total, page, perPage } — total permite paginar sin traer todo.
export async function getProductosPorCategoria(categoria, opts = {}) {
  const {
    sub = null,
    marcas = [],
    soloEnStock = true,
    soloEnOferta = false,
    precioDesde = null,
    precioHasta = null,
    orden = 'default',
    page = 1,
    perPage = 24,
  } = opts

  let q = getSupabase()
    .from('productos_catalogo')
    .select(COLUMNAS, { count: 'exact' })
    .eq('categoria', categoria)

  if (sub) q = q.eq(campoSub(categoria), sub)
  if (soloEnStock) q = q.gt('stock', 0)
  if (soloEnOferta) q = q.eq('en_oferta', true)
  if (precioDesde != null) q = q.gte('precio', precioDesde)
  if (precioHasta != null) q = q.lte('precio', precioHasta)
  if (Array.isArray(marcas) && marcas.length) q = q.in('marca', marcas)

  if (orden === 'precio-asc') q = q.order('precio', { ascending: true })
  else if (orden === 'precio-desc') q = q.order('precio', { ascending: false })
  else if (orden === 'nombre') q = q.order('nombre', { ascending: true })
  else q = q.order('stock', { ascending: false }).order('id', { ascending: true }) // en stock primero, estable

  const desde = Math.max(0, (page - 1) * perPage)
  q = q.range(desde, desde + perPage - 1)

  const { data, count, error } = await q
  if (error) throw new Error(error.message)
  return { productos: data || [], total: count ?? 0, page, perPage }
}

// Marcas disponibles en una categoría (para el panel de filtros). PostgREST no hace
// SELECT DISTINCT, así que traemos solo la columna marca y deduplicamos en memoria.
export async function getMarcasPorCategoria(categoria) {
  const { data, error } = await getSupabase()
    .from('productos_catalogo')
    .select('marca')
    .eq('categoria', categoria)
    .gt('stock', 0)
    .range(0, 20000)
  if (error) {
    console.error('getMarcasPorCategoria:', error.message)
    return []
  }
  return [...new Set((data || []).map(r => r.marca).filter(Boolean))].sort((a, b) => a.localeCompare(b))
}

// Búsqueda de texto por nombre (full-text en español: tolera varias palabras y acentos, y
// es segura ante entradas raras porque websearch_to_tsquery parsea la consulta del usuario).
export async function buscarProductos(query, opts = {}) {
  const { page = 1, perPage = 24, soloEnStock = false } = opts
  const texto = (query || '').trim()
  if (!texto) return { productos: [], total: 0, page, perPage }

  let q = getSupabase()
    .from('productos_catalogo')
    .select(COLUMNAS, { count: 'exact' })
    .textSearch('nombre', texto, { type: 'websearch', config: 'spanish' })

  if (soloEnStock) q = q.gt('stock', 0)

  const desde = Math.max(0, (page - 1) * perPage)
  q = q.range(desde, desde + perPage - 1)

  const { data, count, error } = await q
  if (error) throw new Error(error.message)
  return { productos: data || [], total: count ?? 0, page, perPage }
}

// Resuelve una lista de SKUs contra la tabla de catálogo. Devuelve un Map sku->producto;
// el llamador conserva el orden original de sus SKUs.
export async function getProductosPorSkus(skus) {
  const limpios = [...new Set((skus || []).map(s => String(s)).filter(Boolean))]
  if (limpios.length === 0) return new Map()
  const { data, error } = await getSupabase()
    .from('productos_catalogo')
    .select(COLUMNAS)
    .in('sku', limpios)
  if (error) {
    console.error('getProductosPorSkus:', error.message)
    return new Map()
  }
  return new Map((data || []).map(p => [String(p.sku), p]))
}

// Lista curada de SKUs (destacados/novedades/promociones) en el orden del admin.
const TABLAS_FEATURED = new Set(['destacados', 'novedades', 'promociones'])
export async function getFeaturedSkus(tabla) {
  if (!TABLAS_FEATURED.has(tabla)) return []
  const { data, error } = await getSupabase()
    .from(tabla)
    .select('sku')
    .order('orden', { ascending: true })
  if (error) {
    console.error('getFeaturedSkus:', error.message)
    return []
  }
  return (data || []).map(r => String(r.sku)).filter(Boolean)
}

// Ranking de más vendidos a partir de los pedidos (misma lógica que /api/mas-vendidos).
export async function getMasVendidos(limite = 24) {
  const { data: pedidos, error } = await getSupabase()
    .from('pedidos')
    .select('productos')
    .not('productos', 'is', null)
  if (error) {
    console.error('getMasVendidos:', error.message)
    return []
  }
  const conteo = {}
  for (const pedido of pedidos || []) {
    const prods = Array.isArray(pedido.productos) ? pedido.productos : []
    for (const prod of prods) {
      const key = prod.sku || prod.nombre
      if (!key) continue
      if (!conteo[key]) conteo[key] = { sku: prod.sku || null, ventas: 0 }
      conteo[key].ventas += prod.cantidad || 1
    }
  }
  return Object.values(conteo)
    .filter(p => p.sku)
    .sort((a, b) => b.ventas - a.ventas)
    .slice(0, limite)
}

// Productos similares (misma subcategoría/tipo si existe, si no misma categoría), en stock,
// excluyendo el producto actual. Para la fila "Productos similares" de la página de producto.
export async function getRelacionados(producto, limite = 8) {
  if (!producto) return []
  const base = () => getSupabase()
    .from('productos_catalogo')
    .select(COLUMNAS)
    .eq('categoria', producto.categoria)
    .gt('stock', 0)
    .neq('id', producto.id)
    .order('stock', { ascending: false })

  const campo = producto.subcategoria ? 'subcategoria' : (producto.tipo_periferico ? 'tipo_periferico' : null)
  const valor = producto.subcategoria || producto.tipo_periferico

  let data = []
  if (campo) {
    const r = await base().eq(campo, valor).limit(limite)
    if (!r.error) data = r.data || []
  }
  if (data.length < 4) {
    const r = await base().limit(limite) // fallback: misma categoría
    if (!r.error) data = r.data || []
  }
  return data.slice(0, limite)
}

// Recalcula un pedido DESDE EL SERVIDOR. El carrito que manda el navegador trae precios que
// el usuario puede manipular (DevTools, localStorage, request directo), así que NUNCA se
// confían: resolvemos cada línea contra productos_catalogo por su id y usamos el precio real
// de la base de datos. El cliente solo decide qué productos y cuántas unidades.
// Devuelve { ok: true, productos, total } o { ok: false, error } con un mensaje mostrable.
export async function recalcularPedido(productosCliente) {
  if (!Array.isArray(productosCliente) || productosCliente.length === 0) {
    return { ok: false, error: 'El pedido no tiene productos' }
  }

  const ids = [...new Set(productosCliente.map(p => Number(p?.id)).filter(Number.isFinite))]
  if (ids.length === 0) return { ok: false, error: 'Productos inválidos' }

  const { data, error } = await getSupabase()
    .from('productos_catalogo')
    .select(COLUMNAS)
    .in('id', ids)
  if (error) {
    console.error('recalcularPedido:', error.message)
    return { ok: false, error: 'No se pudo validar el pedido. Intenta de nuevo.' }
  }

  const porId = new Map((data || []).map(p => [p.id, p]))
  const productos = []
  for (const linea of productosCliente) {
    const real = porId.get(Number(linea?.id))
    // Única causa de rechazo: el producto ya no existe en el catálogo (no se le puede
    // asignar un precio). No validamos stock acá para no cambiar el comportamiento actual
    // del checkout; eso se maneja aparte.
    if (!real) return { ok: false, error: 'Uno de los productos ya no está disponible.' }

    // La cantidad solo se sanea (entero >= 1); nunca se rechaza un pedido normal por esto.
    const cantidad = Math.max(1, Math.floor(Number(linea?.cantidad) || 1))

    productos.push({
      id: real.id,
      sku: real.sku,
      nombre: real.nombre,
      marca: real.marca,
      imagen: real.imagen,
      precio: real.precio, // precio real del servidor, no el del cliente
      cantidad,
    })
  }

  const total = productos.reduce((acc, p) => acc + p.precio * p.cantidad, 0)
  if (total <= 0) return { ok: false, error: 'Total inválido.' }

  return { ok: true, productos, total }
}

// Todos los productos en oferta (en_oferta = true), en stock. Alimenta la página de
// Promociones de forma automática: cualquier producto con descuento (total_oferta menor
// que total) aparece sin que el admin tenga que agregarlo a mano.
export async function getProductosEnOferta(limite = 200) {
  const { data, error } = await getSupabase()
    .from('productos_catalogo')
    .select(COLUMNAS)
    .eq('en_oferta', true)
    .gt('stock', 0)
    .order('stock', { ascending: false })
    .order('id', { ascending: true })
    .limit(limite)
  if (error) {
    console.error('getProductosEnOferta:', error.message)
    return []
  }
  return data || []
}
