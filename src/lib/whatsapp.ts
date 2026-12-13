import type { LineaPedido } from './tipos'

/** 35000 -> "$35.000" (pesos colombianos, sin decimales). */
export function cop(n: number): string {
  const signo = n < 0 ? '-' : ''
  return signo + '$' + String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

/** Deja solo dígitos y agrega el 57 a un celular colombiano de 10 dígitos. */
export function normalizarWhatsapp(raw: string): string {
  const d = raw.replace(/\D/g, '')
  if (d.length === 10 && d.startsWith('3')) return '57' + d
  return d
}

export function numeroValido(n: string): boolean {
  return /^[0-9]{10,15}$/.test(n)
}

/** Código corto y legible del pedido para que vendedor y cliente hablen del mismo. */
export function codigoPedido(id: string): string {
  return id.replace(/-/g, '').slice(0, 6).toUpperCase()
}

type DatosMensaje = {
  id: string
  tienda: string
  items: LineaPedido[]
  total: number
  cliente_nombre: string
  telefono?: string
  direccion: string
  notas?: string
}

export function mensajePedido(p: DatosMensaje): string {
  const lineas = p.items.map((i) => {
    const variante = i.variante ? ` (${i.variante})` : ''
    return `• ${i.cantidad} x ${i.nombre}${variante} — ${cop(i.cantidad * i.precio_unitario)}`
  })
  const partes = [
    `Hola ${p.tienda}, quiero hacer este pedido (#${codigoPedido(p.id)}):`,
    '',
    ...lineas,
    '',
    `*Total: ${cop(p.total)}*`,
    '',
    `Nombre: ${p.cliente_nombre.trim()}`,
  ]
  if (p.telefono?.trim()) partes.push(`Teléfono: ${p.telefono.trim()}`)
  partes.push(`Dirección: ${p.direccion.trim()}`)
  if (p.notas?.trim()) partes.push(`Notas: ${p.notas.trim()}`)
  return partes.join('\n')
}

export function enlaceWhatsapp(numero: string, texto: string): string {
  return `https://wa.me/${normalizarWhatsapp(numero)}?text=${encodeURIComponent(texto)}`
}
