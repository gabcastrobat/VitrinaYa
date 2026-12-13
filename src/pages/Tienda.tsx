import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CarritoProvider, useCarrito } from '../cart/CarritoContext'
import { claveItem } from '../cart/carrito'
import { api } from '../lib/api'
import type { DatosCliente, Producto, Tienda as TTienda } from '../lib/tipos'
import { codigoPedido, cop, enlaceWhatsapp, mensajePedido } from '../lib/whatsapp'

export default function Tienda() {
  const { slug = '' } = useParams()
  return (
    <CarritoProvider slug={slug} key={slug}>
      <Vitrina slug={slug} />
    </CarritoProvider>
  )
}

function Vitrina({ slug }: { slug: string }) {
  const [tienda, setTienda] = useState<TTienda | null | undefined>(undefined)
  const [productos, setProductos] = useState<Producto[]>([])
  const [error, setError] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [abierto, setAbierto] = useState(false)
  const { unidades, total } = useCarrito()

  useEffect(() => {
    let vivo = true
    ;(async () => {
      try {
        const t = await api.getTienda(slug)
        if (!vivo) return
        setTienda(t)
        if (t) {
          const ps = await api.getProductosPublicos(t.id)
          if (vivo) setProductos(ps)
          document.title = `${t.nombre} · VitrinaYa`
        }
      } catch (e) {
        if (vivo) setError((e as Error).message)
      }
    })()
    return () => { vivo = false }
  }, [slug])

  const visibles = useMemo(() => {
    const q = normalizar(busqueda)
    return q ? productos.filter((p) => normalizar(p.nombre).includes(q)) : productos
  }, [productos, busqueda])

  if (error) return <Centro titulo="No pudimos cargar la tienda" texto={error} />
  if (tienda === undefined) return <Centro titulo="Cargando…" />
  if (tienda === null) return <Centro titulo="Esta tienda no existe" texto="Revisa el enlace que te compartieron." />

  return (
    <div className="vitrina">
      <header className="vitrina-cabecera">
        <div className="contenedor">
          <p className="eyebrow">Catálogo</p>
          <h1>{tienda.nombre}</h1>
          <p className="sub">Arma tu pedido y lo enviamos por WhatsApp. Sin registrarte.</p>
          <input
            className="buscador"
            type="search"
            placeholder="Buscar producto…"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            aria-label="Buscar producto"
          />
        </div>
      </header>

      <main className="contenedor">
        {visibles.length === 0 ? (
          <p className="vacio">{productos.length ? `Nada coincide con “${busqueda}”.` : 'Esta tienda aún no tiene productos.'}</p>
        ) : (
          <div className="grilla">
            {visibles.map((p) => <TarjetaProducto key={p.id} producto={p} />)}
          </div>
        )}
      </main>

      {unidades > 0 && !abierto && (
        <button className="barra-carrito" onClick={() => setAbierto(true)}>
          <span className="burbuja">{unidades}</span>
          Ver pedido
          <strong>{cop(total)}</strong>
        </button>
      )}

      {abierto && <Carrito tienda={tienda} onCerrar={() => setAbierto(false)} />}

      <footer className="pie">Hecho con <Link to="/">VitrinaYa</Link></footer>
    </div>
  )
}

function TarjetaProducto({ producto: p }: { producto: Producto }) {
  const { estado, dispatch } = useCarrito()
  const [variante, setVariante] = useState<string | null>(null)
  const [aviso, setAviso] = useState('')
  const agotado = p.stock <= 0
  const enCarrito = estado.items.filter((i) => i.producto_id === p.id).reduce((s, i) => s + i.cantidad, 0)

  function agregar() {
    if (p.variantes.length && !variante) {
      setAviso('Elige una opción')
      return
    }
    if (enCarrito >= p.stock) {
      setAviso(`Solo hay ${p.stock} disponibles`)
      return
    }
    dispatch({ tipo: 'agregar', producto: p, variante })
    setAviso('¡Agregado!')
    setTimeout(() => setAviso(''), 1200)
  }

  return (
    <article className={`tarjeta ${agotado ? 'agotado' : ''}`}>
      <div className="foto">
        {p.foto_url ? <img src={p.foto_url} alt={p.nombre} loading="lazy" /> : <span>{p.nombre[0]}</span>}
        {agotado && <span className="sello">Agotado</span>}
      </div>
      <div className="tarjeta-cuerpo">
        <h3>{p.nombre}</h3>
        <p className="precio">{cop(p.precio)}</p>
        {p.variantes.length > 0 && (
          <div className="chips" role="radiogroup" aria-label="Opciones">
            {p.variantes.map((v) => (
              <button
                key={v}
                role="radio"
                aria-checked={variante === v}
                className={`chip ${variante === v ? 'activo' : ''}`}
                onClick={() => { setVariante(v); setAviso('') }}
                disabled={agotado}
              >
                {v}
              </button>
            ))}
          </div>
        )}
        <button className="btn btn-primario" onClick={agregar} disabled={agotado}>
          {agotado ? 'Sin stock' : 'Agregar'}
        </button>
        <p className="aviso" aria-live="polite">{aviso || (enCarrito ? `${enCarrito} en tu pedido` : '')}</p>
      </div>
    </article>
  )
}

const CLAVE_CLIENTE = 'vitrinaya:cliente'

function Carrito({ tienda, onCerrar }: { tienda: TTienda; onCerrar: () => void }) {
  const { estado, dispatch, total } = useCarrito()
  const [datos, setDatos] = useState<DatosCliente>(() => {
    try {
      const guardado = JSON.parse(localStorage.getItem(CLAVE_CLIENTE) || '{}')
      return { cliente_nombre: '', telefono: '', direccion: '', ...guardado, notas: '' }
    } catch {
      return { cliente_nombre: '', telefono: '', direccion: '', notas: '' }
    }
  })
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const [listo, setListo] = useState<{ codigo: string; enlace: string } | null>(null)

  const campo = (k: keyof DatosCliente) => ({
    value: datos[k],
    onChange: (e: { target: { value: string } }) => setDatos({ ...datos, [k]: e.target.value }),
  })

  async function pedir(e: FormEvent) {
    e.preventDefault()
    setError('')
    // Abrimos la pestaña ya, dentro del clic, para que el navegador no la bloquee
    // mientras esperamos a que se guarde el pedido.
    const ventana = window.open('', '_blank')
    setEnviando(true)
    try {
      const creado = await api.crearPedido(tienda.slug, {
        ...datos,
        items: estado.items.map((i) => ({ producto_id: i.producto_id, variante: i.variante, cantidad: i.cantidad })),
      })
      const texto = mensajePedido({ ...datos, id: creado.id, tienda: tienda.nombre, items: creado.items, total: creado.total })
      const enlace = enlaceWhatsapp(creado.whatsapp, texto)
      const { notas: _n, ...recordar } = datos
      localStorage.setItem(CLAVE_CLIENTE, JSON.stringify(recordar))
      dispatch({ tipo: 'vaciar' })
      setListo({ codigo: codigoPedido(creado.id), enlace })
      if (ventana) ventana.location.href = enlace
      else window.location.href = enlace
    } catch (err) {
      ventana?.close()
      setError((err as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="capa" onClick={onCerrar}>
      <aside className="panel-carrito" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Tu pedido">
        <div className="panel-carrito-cabecera">
          <h2>{listo ? 'Pedido listo' : 'Tu pedido'}</h2>
          <button className="btn-icono" onClick={onCerrar} aria-label="Cerrar">✕</button>
        </div>

        {listo ? (
          <div className="listo">
            <p className="grande">Pedido <strong>#{listo.codigo}</strong> registrado.</p>
            <p>Se abrió WhatsApp con el mensaje escrito. Solo tienes que tocar <strong>Enviar</strong>.</p>
            <a className="btn btn-whatsapp" href={listo.enlace} target="_blank" rel="noreferrer">Abrir WhatsApp otra vez</a>
            <button className="btn btn-suave" onClick={onCerrar}>Seguir viendo</button>
          </div>
        ) : estado.items.length === 0 ? (
          <p className="vacio">Tu carrito está vacío.</p>
        ) : (
          <>
            <ul className="lineas">
              {estado.items.map((i) => {
                const k = claveItem(i)
                return (
                  <li key={k}>
                    <div className="linea-info">
                      <strong>{i.nombre}</strong>
                      {i.variante && <span className="muted"> · {i.variante}</span>}
                      <div className="muted">{cop(i.precio)} c/u</div>
                    </div>
                    <div className="cantidad">
                      <button onClick={() => dispatch({ tipo: 'cambiar', clave: k, cantidad: i.cantidad - 1 })} aria-label="Quitar uno">−</button>
                      <span>{i.cantidad}</span>
                      <button onClick={() => dispatch({ tipo: 'cambiar', clave: k, cantidad: i.cantidad + 1 })} aria-label="Agregar uno">+</button>
                    </div>
                    <strong className="linea-total">{cop(i.precio * i.cantidad)}</strong>
                  </li>
                )
              })}
            </ul>
            <div className="total"><span>Total</span><strong>{cop(total)}</strong></div>

            <form className="form" onSubmit={pedir}>
              <label>Tu nombre<input required maxLength={120} autoComplete="name" {...campo('cliente_nombre')} /></label>
              <label>Dirección de entrega<input required maxLength={300} autoComplete="street-address" placeholder="Calle, número, barrio, ciudad" {...campo('direccion')} /></label>
              <label><span>Celular <span className="muted">(opcional)</span></span><input type="tel" maxLength={30} autoComplete="tel" {...campo('telefono')} /></label>
              <label><span>Notas <span className="muted">(opcional)</span></span><textarea rows={2} maxLength={500} placeholder="Ej.: es para regalo, entregar después de las 5" {...campo('notas')} /></label>
              {error && <p className="error">{error}</p>}
              <button className="btn btn-whatsapp" disabled={enviando}>
                {enviando ? 'Guardando pedido…' : `Pedir por WhatsApp · ${cop(total)}`}
              </button>
              <p className="muted pequeño">El precio final se confirma con la tienda. No pagas nada aquí.</p>
            </form>
          </>
        )}
      </aside>
    </div>
  )
}

function Centro({ titulo, texto }: { titulo: string; texto?: string }) {
  return (
    <div className="centro">
      <h1>{titulo}</h1>
      {texto && <p>{texto}</p>}
    </div>
  )
}

const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
