import { createContext, useContext, useEffect, useMemo, useReducer, type ReactNode } from 'react'
import { cargarCarrito, carritoReducer, totalCarrito, unidadesCarrito, type AccionCarrito, type EstadoCarrito } from './carrito'

type Valor = {
  estado: EstadoCarrito
  dispatch: (a: AccionCarrito) => void
  total: number
  unidades: number
}

const Ctx = createContext<Valor | null>(null)

/** Un carrito por tienda, guardado en localStorage: sobrevive a recargas sin pedir login. */
export function CarritoProvider({ slug, children }: { slug: string; children: ReactNode }) {
  const clave = `vitrinaya:carrito:${slug}`
  const [estado, dispatch] = useReducer(carritoReducer, clave, cargarCarrito)

  useEffect(() => {
    localStorage.setItem(clave, JSON.stringify(estado))
  }, [clave, estado])

  const valor = useMemo(
    () => ({ estado, dispatch, total: totalCarrito(estado), unidades: unidadesCarrito(estado) }),
    [estado],
  )
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

export function useCarrito() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useCarrito debe usarse dentro de CarritoProvider')
  return v
}
