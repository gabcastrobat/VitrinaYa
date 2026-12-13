export type Tienda = {
  id: string
  nombre: string
  slug: string
  whatsapp: string
  owner_id: string
}

export type Producto = {
  id: string
  tienda_id: string
  nombre: string
  precio: number
  foto_url: string | null
  stock: number
  activo: boolean
  variantes: string[]
}

export type EstadoPedido = 'nuevo' | 'enviado' | 'entregado'
export const ESTADOS: EstadoPedido[] = ['nuevo', 'enviado', 'entregado']

export type LineaPedido = {
  producto_id?: string | null
  nombre: string
  variante: string | null
  cantidad: number
  precio_unitario: number
}

export type Pedido = {
  id: string
  tienda_id: string
  cliente_nombre: string
  telefono: string | null
  direccion: string
  notas: string | null
  total: number
  estado: EstadoPedido
  creado_en: string
  items: LineaPedido[]
}

export type DatosCliente = {
  cliente_nombre: string
  telefono: string
  direccion: string
  notas: string
}

export type NuevoPedido = DatosCliente & {
  items: { producto_id: string; variante: string | null; cantidad: number }[]
}

export type PedidoCreado = {
  id: string
  total: number
  whatsapp: string
  items: LineaPedido[]
}

export type Sesion = { userId: string; email: string }

export type ProductoForm = Omit<Producto, 'id'> & { id?: string }
export type TiendaForm = Pick<Tienda, 'nombre' | 'slug' | 'whatsapp'>

/** Todo lo que la app necesita de la base de datos. Hay dos implementaciones: Supabase y demo local. */
export interface Api {
  modo: 'supabase' | 'demo'
  // público
  getTienda(slug: string): Promise<Tienda | null>
  getProductosPublicos(tiendaId: string): Promise<Producto[]>
  crearPedido(slug: string, pedido: NuevoPedido): Promise<PedidoCreado>
  // vendedor
  getSesion(): Promise<Sesion | null>
  onSesion(cb: (s: Sesion | null) => void): () => void
  entrar(email: string, password: string): Promise<void>
  registrarse(email: string, password: string): Promise<{ confirmarCorreo: boolean }>
  salir(): Promise<void>
  getMiTienda(): Promise<Tienda | null>
  guardarTienda(datos: TiendaForm, id?: string): Promise<Tienda>
  getMisProductos(tiendaId: string): Promise<Producto[]>
  guardarProducto(p: ProductoForm): Promise<Producto>
  borrarProducto(id: string): Promise<void>
  subirFoto(file: File): Promise<string>
  getPedidos(tiendaId: string): Promise<Pedido[]>
  cambiarEstado(id: string, estado: EstadoPedido): Promise<void>
}
