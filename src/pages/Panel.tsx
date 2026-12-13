import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { ESTADOS, type EstadoPedido, type Pedido, type Producto, type ProductoForm, type Sesion, type Tienda } from '../lib/tipos'
import { codigoPedido, cop, enlaceWhatsapp, normalizarWhatsapp, numeroValido } from '../lib/whatsapp'

export default function Panel() {
  const [sesion, setSesion] = useState<Sesion | null | undefined>(undefined)

  useEffect(() => {
    api.getSesion().then(setSesion)
    return api.onSesion(setSesion)
  }, [])

  if (sesion === undefined) return <div className="centro"><p>Cargando…</p></div>
  if (!sesion) return <Login />
  return <Escritorio sesion={sesion} />
}

// ─────────────────────────── Login ───────────────────────────
function Login() {
  const [modo, setModo] = useState<'entrar' | 'registro'>('entrar')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [cargando, setCargando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setError(''); setMensaje(''); setCargando(true)
    try {
      if (modo === 'entrar') await api.entrar(email, password)
      else {
        const r = await api.registrarse(email, password)
        if (r.confirmarCorreo) setMensaje('Te enviamos un correo para confirmar la cuenta. Después vuelve y entra.')
      }
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setCargando(false)
    }
  }

  return (
    <div className="login">
      <form className="tarjeta-form" onSubmit={enviar}>
        <Link to="/" className="marca">VitrinaYa</Link>
        <h1>{modo === 'entrar' ? 'Entra a tu panel' : 'Crea tu cuenta'}</h1>
        {api.modo === 'demo' && <p className="nota">Modo demo: escribe cualquier correo y contraseña.</p>}
        <label>Correo<input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Contraseña<input type="password" required minLength={6} autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {error && <p className="error">{error}</p>}
        {mensaje && <p className="ok">{mensaje}</p>}
        <button className="btn btn-primario" disabled={cargando}>{cargando ? 'Un momento…' : modo === 'entrar' ? 'Entrar' : 'Crear cuenta'}</button>
        <button type="button" className="btn-link" onClick={() => setModo(modo === 'entrar' ? 'registro' : 'entrar')}>
          {modo === 'entrar' ? '¿No tienes cuenta? Créala' : 'Ya tengo cuenta'}
        </button>
      </form>
    </div>
  )
}

// ─────────────────────────── Escritorio ───────────────────────────
type Pestana = 'pedidos' | 'productos' | 'tienda'

function Escritorio({ sesion }: { sesion: Sesion }) {
  const [tienda, setTienda] = useState<Tienda | null | undefined>(undefined)
  const [pestana, setPestana] = useState<Pestana>('pedidos')
  const [error, setError] = useState('')

  useEffect(() => {
    api.getMiTienda().then(setTienda).catch((e) => setError(e.message))
  }, [sesion.userId])

  if (error) return <div className="centro"><p className="error">{error}</p></div>
  if (tienda === undefined) return <div className="centro"><p>Cargando…</p></div>

  return (
    <div className="panel">
      <header className="panel-cabecera">
        <div className="contenedor fila">
          <Link to="/" className="marca">VitrinaYa</Link>
          {tienda && (
            <nav className="pestanas">
              {(['pedidos', 'productos', 'tienda'] as Pestana[]).map((p) => (
                <button key={p} className={pestana === p ? 'activa' : ''} onClick={() => setPestana(p)}>
                  {p === 'pedidos' ? 'Pedidos' : p === 'productos' ? 'Productos' : 'Mi tienda'}
                </button>
              ))}
            </nav>
          )}
          <button className="btn-link" onClick={() => api.salir()}>Salir</button>
        </div>
      </header>
      <main className="contenedor">
        {!tienda ? (
          <div className="bienvenida">
            <h1>Crea tu tienda</h1>
            <p className="muted">Con estos datos armamos tu enlace para compartir en Instagram y WhatsApp.</p>
            <FormTienda onGuardada={(t) => { setTienda(t); setPestana('productos') }} />
          </div>
        ) : pestana === 'pedidos' ? (
          <Pedidos tienda={tienda} />
        ) : pestana === 'productos' ? (
          <Productos tienda={tienda} />
        ) : (
          <div className="bloque">
            <h2>Mi tienda</h2>
            <EnlaceTienda tienda={tienda} />
            <FormTienda tienda={tienda} onGuardada={setTienda} />
          </div>
        )}
      </main>
    </div>
  )
}

function EnlaceTienda({ tienda }: { tienda: Tienda }) {
  const url = `${location.origin}/t/${tienda.slug}`
  const [copiado, setCopiado] = useState(false)
  return (
    <div className="enlace">
      <span className="muted">Tu enlace:</span>
      <a href={url} target="_blank" rel="noreferrer">{url}</a>
      <button className="btn btn-suave" onClick={async () => { await navigator.clipboard.writeText(url); setCopiado(true); setTimeout(() => setCopiado(false), 1500) }}>
        {copiado ? 'Copiado' : 'Copiar'}
      </button>
    </div>
  )
}

function FormTienda({ tienda, onGuardada }: { tienda?: Tienda; onGuardada: (t: Tienda) => void }) {
  const [nombre, setNombre] = useState(tienda?.nombre ?? '')
  const [slug, setSlug] = useState(tienda?.slug ?? '')
  const [slugTocado, setSlugTocado] = useState(!!tienda)
  const [whatsapp, setWhatsapp] = useState(tienda?.whatsapp ?? '')
  const [error, setError] = useState('')
  const [ok, setOk] = useState('')
  const [guardando, setGuardando] = useState(false)

  async function guardar(e: FormEvent) {
    e.preventDefault()
    setError(''); setOk('')
    const numero = normalizarWhatsapp(whatsapp)
    if (!numeroValido(numero)) return setError('Escribe el número de WhatsApp con indicativo, ej. 3001234567 o 573001234567')
    if (!/^[a-z0-9-]{3,40}$/.test(slug)) return setError('El enlace solo puede tener minúsculas, números y guiones (3 a 40)')
    setGuardando(true)
    try {
      const t = await api.guardarTienda({ nombre: nombre.trim(), slug, whatsapp: numero }, tienda?.id)
      setWhatsapp(t.whatsapp)
      setOk('Guardado')
      onGuardada(t)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <form className="form ancho-medio" onSubmit={guardar}>
      <label>Nombre de la tienda
        <input required maxLength={80} value={nombre} onChange={(e) => { setNombre(e.target.value); if (!slugTocado) setSlug(aSlug(e.target.value)) }} />
      </label>
      <label>Enlace
        <div className="prefijo"><span>/t/</span><input required value={slug} onChange={(e) => { setSlugTocado(true); setSlug(aSlug(e.target.value, false)) }} /></div>
      </label>
      <label>WhatsApp donde llegan los pedidos
        <input required type="tel" placeholder="3001234567" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} />
      </label>
      {error && <p className="error">{error}</p>}
      {ok && <p className="ok">{ok}</p>}
      <button className="btn btn-primario" disabled={guardando}>{guardando ? 'Guardando…' : tienda ? 'Guardar cambios' : 'Crear tienda'}</button>
    </form>
  )
}

// ─────────────────────────── Pedidos ───────────────────────────
const ETIQUETA: Record<EstadoPedido, string> = { nuevo: 'Nuevo', enviado: 'Enviado', entregado: 'Entregado' }

function Pedidos({ tienda }: { tienda: Tienda }) {
  const [pedidos, setPedidos] = useState<Pedido[] | null>(null)
  const [filtro, setFiltro] = useState<EstadoPedido | 'todos'>('todos')
  const [error, setError] = useState('')

  const cargar = useCallback(() => {
    api.getPedidos(tienda.id).then(setPedidos).catch((e) => setError(e.message))
  }, [tienda.id])

  useEffect(() => {
    cargar()
    const t = setInterval(cargar, 30_000) // los pedidos nuevos aparecen solos
    return () => clearInterval(t)
  }, [cargar])

  async function cambiar(p: Pedido, estado: EstadoPedido) {
    if (p.estado === 'nuevo' && estado !== 'nuevo' && !confirm('Al marcarlo como enviado se descuenta el stock de estos productos. ¿Seguimos?')) return
    setPedidos((ps) => ps?.map((x) => (x.id === p.id ? { ...x, estado } : x)) ?? null)
    try {
      await api.cambiarEstado(p.id, estado)
    } catch (e) {
      setError((e as Error).message)
      cargar()
    }
  }

  if (error) return <p className="error">{error}</p>
  if (!pedidos) return <p className="muted">Cargando pedidos…</p>

  const visibles = filtro === 'todos' ? pedidos : pedidos.filter((p) => p.estado === filtro)
  const cuenta = (e: EstadoPedido) => pedidos.filter((p) => p.estado === e).length

  return (
    <div className="bloque">
      <div className="fila entre">
        <h2>Pedidos</h2>
        <button className="btn btn-suave" onClick={cargar}>Actualizar</button>
      </div>
      <div className="filtros">
        <button className={filtro === 'todos' ? 'activo' : ''} onClick={() => setFiltro('todos')}>Todos ({pedidos.length})</button>
        {ESTADOS.map((e) => (
          <button key={e} className={filtro === e ? 'activo' : ''} onClick={() => setFiltro(e)}>{ETIQUETA[e]} ({cuenta(e)})</button>
        ))}
      </div>
      {visibles.length === 0 ? (
        <div className="vacio">
          <p>{pedidos.length ? 'No hay pedidos en este estado.' : 'Aún no tienes pedidos.'}</p>
          {!pedidos.length && <EnlaceTienda tienda={tienda} />}
        </div>
      ) : (
        <ul className="pedidos">
          {visibles.map((p) => (
            <li key={p.id} className={`pedido estado-${p.estado}`}>
              <div className="fila entre">
                <div>
                  <strong>#{codigoPedido(p.id)} · {p.cliente_nombre}</strong>
                  <div className="muted pequeño">{fecha(p.creado_en)}</div>
                </div>
                <select value={p.estado} onChange={(e) => cambiar(p, e.target.value as EstadoPedido)} aria-label="Estado del pedido">
                  {ESTADOS.map((e) => <option key={e} value={e}>{ETIQUETA[e]}</option>)}
                </select>
              </div>
              <ul className="items">
                {p.items.map((i, n) => (
                  <li key={n}>{i.cantidad} × {i.nombre}{i.variante ? ` (${i.variante})` : ''} <span className="muted">{cop(i.cantidad * i.precio_unitario)}</span></li>
                ))}
              </ul>
              <div className="fila entre pequeño">
                <span>📍 {p.direccion}{p.notas ? ` · ${p.notas}` : ''}</span>
                <strong>{cop(p.total)}</strong>
              </div>
              {p.telefono && (
                <a className="btn-link pequeño" target="_blank" rel="noreferrer"
                   href={enlaceWhatsapp(p.telefono, `Hola ${p.cliente_nombre}, te escribimos de ${tienda.nombre} por tu pedido #${codigoPedido(p.id)}.`)}>
                  Escribir al cliente por WhatsApp
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ─────────────────────────── Productos ───────────────────────────
function Productos({ tienda }: { tienda: Tienda }) {
  const [productos, setProductos] = useState<Producto[] | null>(null)
  const [editando, setEditando] = useState<ProductoForm | null>(null)
  const [error, setError] = useState('')

  const cargar = useCallback(() => {
    api.getMisProductos(tienda.id).then(setProductos).catch((e) => setError(e.message))
  }, [tienda.id])
  useEffect(cargar, [cargar])

  async function actualizar(p: Producto, cambios: Partial<Producto>) {
    const nuevo = { ...p, ...cambios }
    setProductos((ps) => ps?.map((x) => (x.id === p.id ? nuevo : x)) ?? null)
    try {
      await api.guardarProducto(nuevo)
    } catch (e) {
      setError((e as Error).message)
      cargar()
    }
  }

  async function borrar(p: Producto) {
    if (!confirm(`¿Borrar “${p.nombre}”? Los pedidos anteriores se conservan.`)) return
    await api.borrarProducto(p.id).catch((e) => setError(e.message))
    cargar()
  }

  if (!productos) return <p className="muted">Cargando productos…</p>

  return (
    <div className="bloque">
      <div className="fila entre">
        <h2>Productos</h2>
        <button className="btn btn-primario" onClick={() => setEditando({ tienda_id: tienda.id, nombre: '', precio: 0, foto_url: null, stock: 1, activo: true, variantes: [] })}>
          + Nuevo producto
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      {productos.length === 0 ? (
        <p className="vacio">Agrega tu primer producto: foto, precio y cuántos tienes.</p>
      ) : (
        <ul className="productos">
          {productos.map((p) => (
            <li key={p.id} className={p.activo ? '' : 'inactivo'}>
              <div className="mini">{p.foto_url ? <img src={p.foto_url} alt="" /> : p.nombre[0]}</div>
              <div className="producto-info">
                <strong>{p.nombre}</strong>
                <div className="muted pequeño">{cop(p.precio)}{p.variantes.length ? ` · ${p.variantes.join(', ')}` : ''}</div>
              </div>
              <div className="cantidad" title="Stock">
                <button onClick={() => actualizar(p, { stock: Math.max(p.stock - 1, 0) })} aria-label="Restar stock">−</button>
                <span className={p.stock === 0 ? 'cero' : ''}>{p.stock}</span>
                <button onClick={() => actualizar(p, { stock: p.stock + 1 })} aria-label="Sumar stock">+</button>
              </div>
              <label className="interruptor" title="Visible en la tienda">
                <input type="checkbox" checked={p.activo} onChange={(e) => actualizar(p, { activo: e.target.checked })} />
                <span>{p.activo ? 'Visible' : 'Oculto'}</span>
              </label>
              <div className="acciones">
                <button className="btn-link" onClick={() => setEditando(p)}>Editar</button>
                <button className="btn-link peligro" onClick={() => borrar(p)}>Borrar</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editando && (
        <EditorProducto
          inicial={editando}
          onCerrar={() => setEditando(null)}
          onGuardado={() => { setEditando(null); cargar() }}
        />
      )}
    </div>
  )
}

function EditorProducto({ inicial, onCerrar, onGuardado }: { inicial: ProductoForm; onCerrar: () => void; onGuardado: () => void }) {
  const [p, setP] = useState(inicial)
  const [variantes, setVariantes] = useState(inicial.variantes.join(', '))
  const [subiendo, setSubiendo] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')

  async function subir(file: File | undefined) {
    if (!file) return
    setError(''); setSubiendo(true)
    try {
      setP({ ...p, foto_url: await api.subirFoto(file) })
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSubiendo(false)
    }
  }

  async function guardar(e: FormEvent) {
    e.preventDefault()
    setError(''); setGuardando(true)
    try {
      const lista = [...new Set(variantes.split(',').map((v) => v.trim()).filter(Boolean))]
      await api.guardarProducto({ ...p, nombre: p.nombre.trim(), variantes: lista })
      onGuardado()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="capa" onClick={onCerrar}>
      <form className="modal form" onSubmit={guardar} onClick={(e) => e.stopPropagation()}>
        <div className="fila entre">
          <h2>{p.id ? 'Editar producto' : 'Nuevo producto'}</h2>
          <button type="button" className="btn-icono" onClick={onCerrar} aria-label="Cerrar">✕</button>
        </div>
        <div className="foto-editor">
          <div className="mini grande">{p.foto_url ? <img src={p.foto_url} alt="" /> : 'Sin foto'}</div>
          <div className="form">
            <label className="btn btn-suave archivo">
              {subiendo ? 'Subiendo…' : 'Subir foto'}
              <input type="file" accept="image/*" onChange={(e) => subir(e.target.files?.[0])} hidden />
            </label>
            <input placeholder="…o pega la URL de una imagen" value={p.foto_url?.startsWith('data:') ? '' : p.foto_url ?? ''} onChange={(e) => setP({ ...p, foto_url: e.target.value || null })} />
          </div>
        </div>
        <label>Nombre<input required maxLength={120} value={p.nombre} onChange={(e) => setP({ ...p, nombre: e.target.value })} /></label>
        <div className="dos">
          <label>Precio (COP)<input required type="number" min={0} step={100} value={p.precio} onChange={(e) => setP({ ...p, precio: Number(e.target.value) })} /></label>
          <label>Stock<input required type="number" min={0} value={p.stock} onChange={(e) => setP({ ...p, stock: Number(e.target.value) })} /></label>
        </div>
        <label><span>Tallas o variantes <span className="muted">(separadas por coma, opcional)</span></span>
          <input placeholder="S, M, L  ·  Rojo, Azul  ·  x6, x12" value={variantes} onChange={(e) => setVariantes(e.target.value)} />
        </label>
        <label className="interruptor">
          <input type="checkbox" checked={p.activo} onChange={(e) => setP({ ...p, activo: e.target.checked })} />
          <span>Visible en la tienda</span>
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primario" disabled={guardando || subiendo}>{guardando ? 'Guardando…' : 'Guardar'}</button>
      </form>
    </div>
  )
}

// ─────────────────────────── utilidades ───────────────────────────
function aSlug(s: string, recortar = true): string {
  const base = s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')
  return (recortar ? base.replace(/^-+|-+$/g, '') : base.replace(/^-+/, '')).slice(0, 40)
}

function fecha(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}
