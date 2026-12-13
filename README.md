# VitrinaYa

Catálogo en línea con pedido por WhatsApp. El cliente arma su carrito, toca **Pedir por WhatsApp** y se abre WhatsApp con el mensaje ya escrito: productos, tallas, cantidades, total y dirección. No hay pagos en línea.

## Probarlo ya (modo demo)

```bash
npm install
npm run dev
```

Sin variables de Supabase, la app corre en **modo demo**: los datos se guardan en `localStorage` y ya viene una tienda de ejemplo en `/t/demo`. En `/panel` entras con cualquier correo y contraseña.

## Conectar Supabase

1. Crea un proyecto en Supabase.
2. En **SQL Editor**, pega y ejecuta [`supabase/schema.sql`](supabase/schema.sql). Crea las tablas, la RLS, la función `crear_pedido`, el trigger de stock y el bucket `productos` para las fotos.
3. Copia `.env.example` como `.env.local` y llena `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` (Project Settings → API).
4. En Authentication → URL Configuration, pon la URL de tu sitio. Si quieres que los vendedores entren sin confirmar el correo, desactiva "Confirm email".

## Desplegar

Vercel o Netlify: build `npm run build`, carpeta `dist`, y las dos variables de entorno. Ya se incluyen `vercel.json` y `public/_redirects`, para que las rutas `/t/slug` y `/panel` funcionen al recargar la página.

## Cómo está hecho

| Ruta | Qué es |
|---|---|
| `/` | Presentación |
| `/t/:slug` | Tienda pública: catálogo, buscador, variantes y carrito |
| `/panel` | Vendedor: login, crear tienda, productos y stock, pedidos con estado |

- **Carrito**: `useReducer` + Context ([src/cart](src/cart)), guardado en `localStorage` por tienda. No deja pasar del stock disponible (sumando todas las variantes).
- **Pedido**: la tienda llama al RPC `crear_pedido`. El RPC recalcula precios y total desde la base de datos (el cliente no puede inventarse un precio), valida stock y variantes, y guarda el pedido y sus ítems. Con la respuesta se arma el mensaje y se abre `https://wa.me/<número>?text=<encodeURIComponent(mensaje)>` ([src/lib/whatsapp.ts](src/lib/whatsapp.ts)).
- **RLS**: el público lee tiendas y productos activos. Solo el dueño ve y edita sus productos y pedidos. Los pedidos se insertan únicamente a través del RPC.
- **Stock**: se descuenta cuando el vendedor marca el pedido como *enviado* (o *entregado*), no al crearlo, porque el cliente puede no terminar de enviar el WhatsApp.
- **Datos**: la interfaz `Api` ([src/lib/tipos.ts](src/lib/tipos.ts)) tiene dos implementaciones: Supabase ([apiSupabase.ts](src/lib/apiSupabase.ts)) y demo ([apiDemo.ts](src/lib/apiDemo.ts)).

Cambios frente al modelo original: `cat_producto.variantes text[]`; en `cat_pedido`, `telefono` y `notas`; en `cat_pedido_item`, `nombre` y `variante` (el nombre se copia para que el historial no cambie si después editas el producto).

## Pruebas

```bash
npm test
```

Cubren el formato de pesos, la normalización del número, el mensaje y el enlace de WhatsApp, y el reducer del carrito.

## Siguiente

- Reporte de ventas por semana en el panel.
- Varias tiendas por usuario (hoy es una por cuenta; `/t/slug` ya está listo para muchas tiendas).
