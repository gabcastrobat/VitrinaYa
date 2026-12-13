-- VitrinaYa: catálogo con pedido por WhatsApp
-- Ejecuta este archivo completo en Supabase > SQL Editor.

-- ─────────────────────────────────────────────
-- Tablas
-- ─────────────────────────────────────────────
create table if not exists cat_tienda (
  id         uuid primary key default gen_random_uuid(),
  nombre     text not null,
  slug       text not null unique check (slug ~ '^[a-z0-9-]{3,40}$'),
  whatsapp   text not null check (whatsapp ~ '^[0-9]{10,15}$'), -- ej. 573001234567
  owner_id   uuid not null unique references auth.users(id) on delete cascade, -- una tienda por usuario (MVP)
  creado_en  timestamptz not null default now()
);

create table if not exists cat_producto (
  id         uuid primary key default gen_random_uuid(),
  tienda_id  uuid not null references cat_tienda(id) on delete cascade,
  nombre     text not null,
  precio     integer not null check (precio >= 0),          -- pesos colombianos, sin decimales
  foto_url   text,
  stock      integer not null default 0 check (stock >= 0),
  activo     boolean not null default true,
  variantes  text[] not null default '{}',                  -- tallas o variantes: {S,M,L}
  creado_en  timestamptz not null default now()
);
create index if not exists cat_producto_tienda_idx on cat_producto(tienda_id);

create table if not exists cat_pedido (
  id              uuid primary key default gen_random_uuid(),
  tienda_id       uuid not null references cat_tienda(id) on delete cascade,
  cliente_nombre  text not null,
  telefono        text,
  direccion       text not null,
  notas           text,
  total           integer not null check (total >= 0),
  estado          text not null default 'nuevo' check (estado in ('nuevo','enviado','entregado')),
  creado_en       timestamptz not null default now()
);
create index if not exists cat_pedido_tienda_idx on cat_pedido(tienda_id, creado_en desc);

create table if not exists cat_pedido_item (
  id               uuid primary key default gen_random_uuid(),
  pedido_id        uuid not null references cat_pedido(id) on delete cascade,
  producto_id      uuid references cat_producto(id) on delete set null,
  nombre           text not null,                -- copia del nombre al momento del pedido
  variante         text,
  cantidad         integer not null check (cantidad > 0),
  precio_unitario  integer not null check (precio_unitario >= 0)
);
create index if not exists cat_pedido_item_pedido_idx on cat_pedido_item(pedido_id);

-- ─────────────────────────────────────────────
-- RLS
-- ─────────────────────────────────────────────
alter table cat_tienda      enable row level security;
alter table cat_producto    enable row level security;
alter table cat_pedido      enable row level security;
alter table cat_pedido_item enable row level security;

-- Tiendas: cualquiera las lee (nombre y WhatsApp son públicos); el dueño crea y edita la suya.
drop policy if exists tienda_select on cat_tienda;
create policy tienda_select on cat_tienda for select using (true);
drop policy if exists tienda_insert on cat_tienda;
create policy tienda_insert on cat_tienda for insert to authenticated with check (owner_id = auth.uid());
drop policy if exists tienda_update on cat_tienda;
create policy tienda_update on cat_tienda for update to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Productos: el público lee solo los activos; el dueño lee y modifica todos los suyos.
drop policy if exists producto_select_publico on cat_producto;
create policy producto_select_publico on cat_producto for select using (activo);
drop policy if exists producto_dueno on cat_producto;
create policy producto_dueno on cat_producto for all to authenticated
  using (exists (select 1 from cat_tienda t where t.id = tienda_id and t.owner_id = auth.uid()))
  with check (exists (select 1 from cat_tienda t where t.id = tienda_id and t.owner_id = auth.uid()));

-- Pedidos: solo el dueño los ve y les cambia el estado.
-- El público NO inserta directo: lo hace con la función crear_pedido (abajo),
-- que toma precios y nombres de la base de datos para que nadie pueda inventarse el total.
drop policy if exists pedido_dueno_select on cat_pedido;
create policy pedido_dueno_select on cat_pedido for select to authenticated
  using (exists (select 1 from cat_tienda t where t.id = tienda_id and t.owner_id = auth.uid()));
drop policy if exists pedido_dueno_update on cat_pedido;
create policy pedido_dueno_update on cat_pedido for update to authenticated
  using (exists (select 1 from cat_tienda t where t.id = tienda_id and t.owner_id = auth.uid()))
  with check (exists (select 1 from cat_tienda t where t.id = tienda_id and t.owner_id = auth.uid()));

drop policy if exists item_dueno_select on cat_pedido_item;
create policy item_dueno_select on cat_pedido_item for select to authenticated
  using (exists (
    select 1 from cat_pedido p join cat_tienda t on t.id = p.tienda_id
    where p.id = pedido_id and t.owner_id = auth.uid()
  ));

-- ─────────────────────────────────────────────
-- Crear pedido (público). Recibe:
--   p_items = [{"producto_id": "...", "variante": "M", "cantidad": 2}, ...]
-- Devuelve el pedido con los precios reales, para armar el mensaje de WhatsApp.
-- ─────────────────────────────────────────────
create or replace function crear_pedido(
  p_slug text,
  p_cliente_nombre text,
  p_telefono text,
  p_direccion text,
  p_notas text,
  p_items jsonb
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tienda    cat_tienda;
  v_pedido_id uuid;
  v_total     integer := 0;
  v_item      jsonb;
  v_prod      cat_producto;
  v_cant      integer;
  v_lineas    jsonb := '[]'::jsonb;
begin
  select * into v_tienda from cat_tienda where slug = p_slug;
  if not found then raise exception 'Tienda no encontrada'; end if;

  if coalesce(trim(p_cliente_nombre), '') = '' or coalesce(trim(p_direccion), '') = '' then
    raise exception 'Faltan el nombre o la dirección';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'El carrito está vacío';
  end if;
  if jsonb_array_length(p_items) > 50 then raise exception 'Demasiados productos'; end if;

  insert into cat_pedido (tienda_id, cliente_nombre, telefono, direccion, notas, total)
  values (v_tienda.id, left(trim(p_cliente_nombre), 120), left(trim(p_telefono), 30),
          left(trim(p_direccion), 300), left(trim(p_notas), 500), 0)
  returning id into v_pedido_id;

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_cant := (v_item->>'cantidad')::integer;
    if v_cant is null or v_cant < 1 or v_cant > 99 then raise exception 'Cantidad inválida'; end if;

    select * into v_prod from cat_producto
     where id = (v_item->>'producto_id')::uuid and tienda_id = v_tienda.id and activo;
    if not found then raise exception 'Un producto ya no está disponible'; end if;
    if v_prod.stock < v_cant then
      raise exception 'No hay suficiente stock de %', v_prod.nombre;
    end if;
    if cardinality(v_prod.variantes) > 0
       and not (coalesce(v_item->>'variante', '') = any (v_prod.variantes)) then
      raise exception 'Elige una talla o variante válida para %', v_prod.nombre;
    end if;

    insert into cat_pedido_item (pedido_id, producto_id, nombre, variante, cantidad, precio_unitario)
    values (v_pedido_id, v_prod.id, v_prod.nombre, nullif(v_item->>'variante', ''), v_cant, v_prod.precio);

    v_total := v_total + v_prod.precio * v_cant;
    v_lineas := v_lineas || jsonb_build_object(
      'nombre', v_prod.nombre, 'variante', nullif(v_item->>'variante', ''),
      'cantidad', v_cant, 'precio_unitario', v_prod.precio);
  end loop;

  update cat_pedido set total = v_total where id = v_pedido_id;

  return jsonb_build_object('id', v_pedido_id, 'total', v_total,
                            'whatsapp', v_tienda.whatsapp, 'items', v_lineas);
end;
$$;

revoke all on function crear_pedido(text, text, text, text, text, jsonb) from public;
grant execute on function crear_pedido(text, text, text, text, text, jsonb) to anon, authenticated;

-- El stock se descuenta cuando el vendedor marca el pedido como "enviado"
-- (no al crearlo: el cliente puede no terminar de mandar el WhatsApp).
create or replace function descontar_stock_al_enviar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.estado = 'nuevo' and new.estado in ('enviado', 'entregado') then
    update cat_producto p
       set stock = greatest(p.stock - i.cantidad, 0)
      from cat_pedido_item i
     where i.pedido_id = new.id and i.producto_id = p.id;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_descontar_stock on cat_pedido;
create trigger trg_descontar_stock after update of estado on cat_pedido
  for each row execute function descontar_stock_al_enviar();

-- ─────────────────────────────────────────────
-- Storage para fotos: bucket público "productos".
-- Cada vendedor sube a la carpeta <su user id>/...
-- ─────────────────────────────────────────────
insert into storage.buckets (id, name, public)
values ('productos', 'productos', true)
on conflict (id) do nothing;

drop policy if exists fotos_subir on storage.objects;
create policy fotos_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'productos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists fotos_borrar on storage.objects;
create policy fotos_borrar on storage.objects for delete to authenticated
  using (bucket_id = 'productos' and (storage.foldername(name))[1] = auth.uid()::text);
