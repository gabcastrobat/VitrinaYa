// Modo demo: imita a Supabase (incluidas las reglas de crear_pedido) usando localStorage.
// Sirve para probar la app sin configurar nada. Los datos viven solo en este navegador.
import type { Api, Pedido, Producto, Sesion, Tienda } from './tipos'

type DB = { tiendas: Tienda[]; productos: Producto[]; pedidos: Pedido[] }

const CLAVE_DB = 'vitrinaya:demo:db'
const CLAVE_SESION = 'vitrinaya:demo:sesion'
const DUENO_DEMO = 'demo-user'

const uid = () => crypto.randomUUID()
const espera = () => new Promise((r) => setTimeout(r, 150))

function foto(texto: string, fondo: string, tinta: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="${fondo}"/><text x="200" y="215" font-family="Georgia, serif" font-size="44" fill="${tinta}" text-anchor="middle">${texto}</text></svg>`
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}

function semilla(): DB {
  const tienda: Tienda = { id: 'tienda-demo', nombre: 'Moda Luna', slug: 'demo', whatsapp: '573001234567', owner_id: DUENO_DEMO }
  const p = (nombre: string, precio: number, stock: number, variantes: string[], fondo: string, tinta: string): Producto => ({
    id: uid(), tienda_id: tienda.id, nombre, precio, stock, variantes, activo: true, foto_url: foto(nombre.split(' ')[0], fondo, tinta),
  })
  return {
    tiendas: [tienda],
    productos: [
      p('Camiseta básica algodón', 35000, 12, ['S', 'M', 'L', 'XL'], '#efe6da', '#7a4b2a'),
      p('Buzo oversize', 89000, 5, ['M', 'L'], '#d9e3df', '#2d5446'),
      p('Jean mom fit', 119000, 0, ['6', '8', '10', '12'], '#d7dfee', '#2f4472'),
      p('Gorra bordada', 39000, 8, [], '#f3dcd9', '#8a3a33'),
      p('Aretes de plata', 45000, 6, [], '#e8e4f1', '#4f3f7a'),
      p('Bolso tejido', 75000, 3, ['Beige', 'Negro'], '#f2ecd2', '#6b5a1e'),
    ],
    pedidos: [],
  }
}

function leer(): DB {
  try {
    const raw = localStorage.getItem(CLAVE_DB)
    if (raw) return JSON.parse(raw)
  } catch { /* se recrea abajo */ }
  const db = semilla()
  localStorage.setItem(CLAVE_DB, JSON.stringify(db))
  return db
}
const guardar = (db: DB) => localStorage.setItem(CLAVE_DB, JSON.stringify(db))

function sesionActual(): Sesion | null {
  const raw = localStorage.getItem(CLAVE_SESION)
  return raw ? JSON.parse(raw) : null
}

const oyentes = new Set<(s: Sesion | null) => void>()
const avisar = () => oyentes.forEach((cb) => cb(sesionActual()))

function exigirSesion(): Sesion {
  const s = sesionActual()
  if (!s) throw new Error('Tu sesión terminó, vuelve a entrar')
  return s
}

export function crearApiDemo(): Api {
  return {
    modo: 'demo',

    async getTienda(slug) {
      await espera()
      return leer().tiendas.find((t) => t.slug === slug) ?? null
    },

    async getProductosPublicos(tiendaId) {
      await espera()
      return leer().productos.filter((p) => p.tienda_id === tiendaId && p.activo)
    },

    async crearPedido(slug, ped) {
      await espera()
      const db = leer()
      const tienda = db.tiendas.find((t) => t.slug === slug)
      if (!tienda) throw new Error('Tienda no encontrada')
      if (!ped.cliente_nombre.trim() || !ped.direccion.trim()) throw new Error('Faltan el nombre o la dirección')
      if (ped.items.length === 0) throw new Error('El carrito está vacío')
      const items = ped.items.map((i) => {
        const prod = db.productos.find((p) => p.id === i.producto_id && p.tienda_id === tienda.id && p.activo)
        if (!prod) throw new Error('Un producto ya no está disponible')
        if (i.cantidad < 1 || i.cantidad > 99) throw new Error('Cantidad inválida')
        if (prod.stock < i.cantidad) throw new Error(`No hay suficiente stock de ${prod.nombre}`)
        if (prod.variantes.length && !prod.variantes.includes(i.variante ?? ''))
          throw new Error(`Elige una talla o variante válida para ${prod.nombre}`)
        return { producto_id: prod.id, nombre: prod.nombre, variante: i.variante || null, cantidad: i.cantidad, precio_unitario: prod.precio }
      })
      const total = items.reduce((s, i) => s + i.cantidad * i.precio_unitario, 0)
      const pedido: Pedido = {
        id: uid(), tienda_id: tienda.id, cliente_nombre: ped.cliente_nombre.trim(), telefono: ped.telefono.trim() || null,
        direccion: ped.direccion.trim(), notas: ped.notas.trim() || null, total, estado: 'nuevo',
        creado_en: new Date().toISOString(), items,
      }
      db.pedidos.unshift(pedido)
      guardar(db)
      return { id: pedido.id, total, whatsapp: tienda.whatsapp, items }
    },

    async getSesion() {
      return sesionActual()
    },

    onSesion(cb) {
      oyentes.add(cb)
      return () => oyentes.delete(cb)
    },

    async entrar(email) {
      await espera()
      // En demo cualquier correo entra y administra la tienda de ejemplo.
      localStorage.setItem(CLAVE_SESION, JSON.stringify({ userId: DUENO_DEMO, email }))
      avisar()
    },

    async registrarse(email, password) {
      await this.entrar(email, password)
      return { confirmarCorreo: false }
    },

    async salir() {
      localStorage.removeItem(CLAVE_SESION)
      avisar()
    },

    async getMiTienda() {
      const s = exigirSesion()
      return leer().tiendas.find((t) => t.owner_id === s.userId) ?? null
    },

    async guardarTienda(datos, id) {
      await espera()
      const s = exigirSesion()
      const db = leer()
      if (db.tiendas.some((t) => t.slug === datos.slug && t.id !== id)) throw new Error('Ese enlace ya lo usa otra tienda. Prueba con otro.')
      let tienda: Tienda
      if (id) {
        const i = db.tiendas.findIndex((t) => t.id === id && t.owner_id === s.userId)
        if (i < 0) throw new Error('No puedes editar esta tienda')
        tienda = db.tiendas[i] = { ...db.tiendas[i], ...datos }
      } else {
        tienda = { id: uid(), owner_id: s.userId, ...datos }
        db.tiendas.push(tienda)
      }
      guardar(db)
      return tienda
    },

    async getMisProductos(tiendaId) {
      await espera()
      return leer().productos.filter((p) => p.tienda_id === tiendaId)
    },

    async guardarProducto(p) {
      await espera()
      exigirSesion()
      const db = leer()
      let prod: Producto
      if (p.id) {
        const i = db.productos.findIndex((x) => x.id === p.id)
        prod = db.productos[i] = { ...db.productos[i], ...p, id: p.id }
      } else {
        prod = { ...p, id: uid() }
        db.productos.unshift(prod)
      }
      guardar(db)
      return prod
    },

    async borrarProducto(id) {
      const db = leer()
      db.productos = db.productos.filter((p) => p.id !== id)
      guardar(db)
    },

    async subirFoto(file) {
      if (file.size > 1_500_000) throw new Error('En modo demo la foto debe pesar menos de 1,5 MB')
      return await new Promise<string>((ok, mal) => {
        const r = new FileReader()
        r.onload = () => ok(String(r.result))
        r.onerror = () => mal(new Error('No se pudo leer la foto'))
        r.readAsDataURL(file)
      })
    },

    async getPedidos(tiendaId) {
      await espera()
      return leer().pedidos.filter((p) => p.tienda_id === tiendaId)
    },

    async cambiarEstado(id, estado) {
      const db = leer()
      const ped = db.pedidos.find((p) => p.id === id)
      if (!ped) return
      // igual que el trigger de la base de datos: descuenta stock al pasar de "nuevo" a enviado/entregado
      if (ped.estado === 'nuevo' && estado !== 'nuevo') {
        for (const it of ped.items) {
          const prod = db.productos.find((p) => p.id === it.producto_id)
          if (prod) prod.stock = Math.max(prod.stock - it.cantidad, 0)
        }
      }
      ped.estado = estado
      guardar(db)
    },
  }
}
