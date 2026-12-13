import { Link } from 'react-router-dom'
import { api } from '../lib/api'

export default function Inicio() {
  return (
    <div className="inicio">
      <div className="contenedor">
        <p className="marca">VitrinaYa</p>
        <h1>Tu catálogo con pedidos por WhatsApp.</h1>
        <p className="sub">
          Tus clientes arman el carrito, tocan <strong>Pedir</strong> y te llega un WhatsApp con productos,
          tallas, total y dirección. Sin pasarelas de pago y sin responder “¿precio?” cien veces.
        </p>
        <div className="botones">
          <Link className="btn btn-primario" to="/panel">Entrar a mi panel</Link>
          {api.modo === 'demo' && <Link className="btn btn-suave" to="/t/demo">Ver tienda de ejemplo</Link>}
        </div>
        <ol className="pasos">
          <li><strong>Sube tus productos</strong> con foto, precio, tallas y stock.</li>
          <li><strong>Comparte tu enlace</strong> en la bio de Instagram o tus estados.</li>
          <li><strong>Recibe pedidos listos</strong> en WhatsApp y llévales el estado en el panel.</li>
        </ol>
        {api.modo === 'demo' && (
          <p className="nota">Modo demo: los datos se guardan solo en este navegador. Configura Supabase en <code>.env.local</code> para usarlo de verdad.</p>
        )}
      </div>
    </div>
  )
}
