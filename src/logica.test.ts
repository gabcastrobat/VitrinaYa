import { describe, expect, it } from 'vitest'
import { carritoReducer, claveItem, totalCarrito, type EstadoCarrito } from './cart/carrito'
import type { Producto } from './lib/tipos'
import { cop, enlaceWhatsapp, mensajePedido, normalizarWhatsapp } from './lib/whatsapp'

const camiseta: Producto = {
  id: 'p1', tienda_id: 't1', nombre: 'Camiseta', precio: 35000, foto_url: null, stock: 3, activo: true, variantes: ['S', 'M'],
}
const vacio: EstadoCarrito = { items: [] }

describe('formato y WhatsApp', () => {
  it('formatea pesos colombianos', () => {
    expect(cop(35000)).toBe('$35.000')
    expect(cop(1250000)).toBe('$1.250.000')
    expect(cop(900)).toBe('$900')
  })

  it('normaliza números de WhatsApp colombianos', () => {
    expect(normalizarWhatsapp('300 123 4567')).toBe('573001234567')
    expect(normalizarWhatsapp('+57 300-123-4567')).toBe('573001234567')
  })

  it('arma el mensaje y el enlace codificado', () => {
    const texto = mensajePedido({
      id: 'abcdef12-0000', tienda: 'Moda Luna', total: 105000, cliente_nombre: 'Ana', direccion: 'Cra 7 # 45-10, Bogotá', notas: 'Regalo & sorpresa',
      items: [
        { nombre: 'Camiseta', variante: 'M', cantidad: 2, precio_unitario: 35000 },
        { nombre: 'Gorra', variante: null, cantidad: 1, precio_unitario: 35000 },
      ],
    })
    expect(texto).toContain('#ABCDEF')
    expect(texto).toContain('• 2 x Camiseta (M) — $70.000')
    expect(texto).toContain('• 1 x Gorra — $35.000')
    expect(texto).toContain('*Total: $105.000*')
    expect(texto).not.toContain('Teléfono')

    const url = enlaceWhatsapp('3001234567', texto)
    expect(url.startsWith('https://wa.me/573001234567?text=')).toBe(true)
    const query = url.split('?text=')[1]
    expect(query).not.toMatch(/[ \n&#]/) // todo va codificado
    expect(decodeURIComponent(url.split('?text=')[1])).toBe(texto)
  })
})

describe('carrito', () => {
  it('suma la misma variante y separa variantes distintas', () => {
    let s = carritoReducer(vacio, { tipo: 'agregar', producto: camiseta, variante: 'M' })
    s = carritoReducer(s, { tipo: 'agregar', producto: camiseta, variante: 'M' })
    s = carritoReducer(s, { tipo: 'agregar', producto: camiseta, variante: 'S' })
    expect(s.items).toHaveLength(2)
    expect(s.items[0].cantidad).toBe(2)
    expect(totalCarrito(s)).toBe(105000)
  })

  it('no deja pasar del stock, sumando todas las variantes', () => {
    let s = carritoReducer(vacio, { tipo: 'agregar', producto: camiseta, variante: 'M', cantidad: 2 })
    s = carritoReducer(s, { tipo: 'agregar', producto: camiseta, variante: 'S', cantidad: 5 })
    expect(s.items.reduce((n, i) => n + i.cantidad, 0)).toBe(3)
    const clave = claveItem({ producto_id: 'p1', variante: 'S' })
    s = carritoReducer(s, { tipo: 'cambiar', clave, cantidad: 10 })
    expect(s.items.find((i) => claveItem(i) === clave)!.cantidad).toBe(1)
  })

  it('quita el ítem al bajar a cero y vacía', () => {
    let s = carritoReducer(vacio, { tipo: 'agregar', producto: camiseta, variante: 'S' })
    s = carritoReducer(s, { tipo: 'cambiar', clave: claveItem(s.items[0]), cantidad: 0 })
    expect(s.items).toHaveLength(0)
    s = carritoReducer(s, { tipo: 'agregar', producto: camiseta, variante: 'S' })
    expect(carritoReducer(s, { tipo: 'vaciar' }).items).toHaveLength(0)
  })

  it('ignora productos agotados', () => {
    const s = carritoReducer(vacio, { tipo: 'agregar', producto: { ...camiseta, stock: 0 }, variante: 'S' })
    expect(s.items).toHaveLength(0)
  })
})
