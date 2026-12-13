import type { Producto } from '../lib/tipos'

export type ItemCarrito = {
  producto_id: string
  nombre: string
  precio: number
  foto_url: string | null
  variante: string | null
  cantidad: number
  stock: number
}

export type EstadoCarrito = { items: ItemCarrito[] }

export type AccionCarrito =
  | { tipo: 'agregar'; producto: Producto; variante: string | null; cantidad?: number }
  | { tipo: 'cambiar'; clave: string; cantidad: number }
  | { tipo: 'quitar'; clave: string }
  | { tipo: 'vaciar' }

export const claveItem = (i: { producto_id: string; variante: string | null }) =>
  `${i.producto_id}|${i.variante ?? ''}`

const MAX = 99
const limitar = (n: number, stock: number) => Math.max(0, Math.min(n, stock, MAX))

export function carritoReducer(estado: EstadoCarrito, accion: AccionCarrito): EstadoCarrito {
  switch (accion.tipo) {
    case 'agregar': {
      const { producto, variante } = accion
      const clave = claveItem({ producto_id: producto.id, variante })
      const existente = estado.items.find((i) => claveItem(i) === clave)
      // el stock es por producto, así que se suma lo que ya hay de otras variantes
      const enCarrito = estado.items
        .filter((i) => i.producto_id === producto.id && claveItem(i) !== clave)
        .reduce((s, i) => s + i.cantidad, 0)
      const disponible = producto.stock - enCarrito
      const nueva = limitar((existente?.cantidad ?? 0) + (accion.cantidad ?? 1), disponible)
      if (nueva <= 0) return estado
      if (existente) {
        return {
          items: estado.items.map((i) =>
            claveItem(i) === clave ? { ...i, cantidad: nueva, precio: producto.precio, stock: producto.stock } : i,
          ),
        }
      }
      return {
        items: [
          ...estado.items,
          {
            producto_id: producto.id,
            nombre: producto.nombre,
            precio: producto.precio,
            foto_url: producto.foto_url,
            variante,
            cantidad: nueva,
            stock: producto.stock,
          },
        ],
      }
    }
    case 'cambiar': {
      const item = estado.items.find((i) => claveItem(i) === accion.clave)
      if (!item) return estado
      const otras = estado.items
        .filter((i) => i.producto_id === item.producto_id && claveItem(i) !== accion.clave)
        .reduce((s, i) => s + i.cantidad, 0)
      const cantidad = limitar(accion.cantidad, item.stock - otras)
      if (cantidad <= 0) return { items: estado.items.filter((i) => claveItem(i) !== accion.clave) }
      return { items: estado.items.map((i) => (claveItem(i) === accion.clave ? { ...i, cantidad } : i)) }
    }
    case 'quitar':
      return { items: estado.items.filter((i) => claveItem(i) !== accion.clave) }
    case 'vaciar':
      return { items: [] }
  }
}

export const totalCarrito = (e: EstadoCarrito) => e.items.reduce((s, i) => s + i.precio * i.cantidad, 0)
export const unidadesCarrito = (e: EstadoCarrito) => e.items.reduce((s, i) => s + i.cantidad, 0)

export function cargarCarrito(clave: string): EstadoCarrito {
  try {
    const raw = localStorage.getItem(clave)
    if (!raw) return { items: [] }
    const data = JSON.parse(raw)
    return Array.isArray(data?.items) ? { items: data.items } : { items: [] }
  } catch {
    return { items: [] }
  }
}
