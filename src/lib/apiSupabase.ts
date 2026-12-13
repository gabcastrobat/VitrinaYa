import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Api, Pedido, Producto, Sesion, Tienda } from './tipos'

const COLS_PRODUCTO = 'id, tienda_id, nombre, precio, foto_url, stock, activo, variantes'

function falla(error: { message: string } | null): void {
  if (error) throw new Error(traducir(error.message))
}

function traducir(msg: string): string {
  if (/Invalid login credentials/i.test(msg)) return 'Correo o contraseña incorrectos'
  if (/already registered/i.test(msg)) return 'Ese correo ya tiene cuenta. Entra con tu contraseña.'
  if (/Password should be/i.test(msg)) return 'La contraseña debe tener al menos 6 caracteres'
  if (/Email not confirmed/i.test(msg)) return 'Confirma tu correo antes de entrar (revisa tu bandeja)'
  if (/cat_tienda_slug_key|duplicate key.*slug/i.test(msg)) return 'Ese enlace ya lo usa otra tienda. Prueba con otro.'
  return msg
}

export function crearApiSupabase(url: string, key: string): Api {
  const sb: SupabaseClient = createClient(url, key)

  const sesionDe = (u: { id: string; email?: string } | null | undefined): Sesion | null =>
    u ? { userId: u.id, email: u.email ?? '' } : null

  return {
    modo: 'supabase',

    async getTienda(slug) {
      const { data, error } = await sb.from('cat_tienda').select('id, nombre, slug, whatsapp, owner_id').eq('slug', slug).maybeSingle()
      falla(error)
      return data as Tienda | null
    },

    async getProductosPublicos(tiendaId) {
      const { data, error } = await sb
        .from('cat_producto')
        .select(COLS_PRODUCTO)
        .eq('tienda_id', tiendaId)
        .eq('activo', true)
        .order('creado_en', { ascending: false })
      falla(error)
      return (data ?? []) as Producto[]
    },

    async crearPedido(slug, p) {
      const { data, error } = await sb.rpc('crear_pedido', {
        p_slug: slug,
        p_cliente_nombre: p.cliente_nombre,
        p_telefono: p.telefono,
        p_direccion: p.direccion,
        p_notas: p.notas,
        p_items: p.items,
      })
      falla(error)
      return data
    },

    async getSesion() {
      const { data } = await sb.auth.getSession()
      return sesionDe(data.session?.user)
    },

    onSesion(cb) {
      const { data } = sb.auth.onAuthStateChange((_e, s) => cb(sesionDe(s?.user)))
      return () => data.subscription.unsubscribe()
    },

    async entrar(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password })
      falla(error)
    },

    async registrarse(email, password) {
      const { data, error } = await sb.auth.signUp({ email, password })
      falla(error)
      return { confirmarCorreo: !data.session }
    },

    async salir() {
      await sb.auth.signOut()
    },

    async getMiTienda() {
      const { data: u } = await sb.auth.getUser()
      if (!u.user) return null
      const { data, error } = await sb.from('cat_tienda').select('id, nombre, slug, whatsapp, owner_id').eq('owner_id', u.user.id).maybeSingle()
      falla(error)
      return data as Tienda | null
    },

    async guardarTienda(datos, id) {
      const { data: u } = await sb.auth.getUser()
      if (!u.user) throw new Error('Tu sesión terminó, vuelve a entrar')
      const q = id
        ? sb.from('cat_tienda').update(datos).eq('id', id)
        : sb.from('cat_tienda').insert({ ...datos, owner_id: u.user.id })
      const { data, error } = await q.select('id, nombre, slug, whatsapp, owner_id').single()
      falla(error)
      return data as Tienda
    },

    async getMisProductos(tiendaId) {
      const { data, error } = await sb.from('cat_producto').select(COLS_PRODUCTO).eq('tienda_id', tiendaId).order('creado_en', { ascending: false })
      falla(error)
      return (data ?? []) as Producto[]
    },

    async guardarProducto(p) {
      const { id, ...resto } = p
      const q = id ? sb.from('cat_producto').update(resto).eq('id', id) : sb.from('cat_producto').insert(resto)
      const { data, error } = await q.select(COLS_PRODUCTO).single()
      falla(error)
      return data as Producto
    },

    async borrarProducto(id) {
      const { error } = await sb.from('cat_producto').delete().eq('id', id)
      falla(error)
    },

    async subirFoto(file) {
      const { data: u } = await sb.auth.getUser()
      if (!u.user) throw new Error('Tu sesión terminó, vuelve a entrar')
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase()
      const ruta = `${u.user.id}/${crypto.randomUUID()}.${ext}`
      const { error } = await sb.storage.from('productos').upload(ruta, file, { contentType: file.type, upsert: false })
      falla(error)
      return sb.storage.from('productos').getPublicUrl(ruta).data.publicUrl
    },

    async getPedidos(tiendaId) {
      const { data, error } = await sb
        .from('cat_pedido')
        .select('id, tienda_id, cliente_nombre, telefono, direccion, notas, total, estado, creado_en, items:cat_pedido_item(nombre, variante, cantidad, precio_unitario)')
        .eq('tienda_id', tiendaId)
        .order('creado_en', { ascending: false })
        .limit(200)
      falla(error)
      return (data ?? []) as Pedido[]
    },

    async cambiarEstado(id, estado) {
      const { error } = await sb.from('cat_pedido').update({ estado }).eq('id', id)
      falla(error)
    },
  }
}
