# Supabase Realtime en este proyecto

Guia corta para entender por que se usa Realtime, donde esta aplicado y como viajan los cambios.

## Objetivo

La pantalla principal debe mostrar `orders` y actualizarse sola cuando una fila se inserta, cambia o se borra en Supabase.

Sin Realtime habria que recargar la pagina, usar un boton de refresco o hacer polling. Con Realtime, Supabase avisa al navegador en el momento del cambio.

## Tabla observada

Tabla:

```txt
public.orders
```

Campos:

```txt
id         uuid
status     text
amount     integer
created_at timestamptz
```

`amount` se guarda en centimos. Ejemplo: `1999` significa `19,99 EUR`.

## Migraciones

### `supabase/migrations/20260624234000_create_orders_realtime.sql`

Crea `orders` y prepara Realtime:

- crea la tabla si no existe;
- activa RLS;
- permite `SELECT` a `anon` y `authenticated`;
- da permisos a `service_role`;
- activa `replica identity full`;
- agrega `public.orders` a la publication `supabase_realtime`.

Puntos importantes:

```sql
alter table public.orders replica identity full;
```

Permite que Realtime tenga informacion suficiente en `UPDATE` y `DELETE`.

```sql
alter publication supabase_realtime add table public.orders;
```

Hace que Supabase publique los cambios de `orders`.

### `supabase/migrations/20260625000000_grant_orders_service_role.sql`

Refuerza permisos para servidor:

```sql
grant usage on schema public to service_role;
grant all on public.orders to service_role;
```

Esto soluciono el error:

```txt
permission denied for table orders
```

## Clientes Supabase

### Cliente navegador

Archivo:

```txt
lib/supabase/client.js
```

Usa solo variables publicas:

```txt
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
```

Se usa desde componentes cliente, incluido Realtime.

### Cliente admin servidor

Archivo:

```txt
lib/supabase/admin.js
```

Usa:

```txt
SUPABASE_SERVICE_ROLE_KEY
```

Solo debe importarse en codigo servidor. En este proyecto se usa en:

```txt
app/api/stripe/checkout/route.js
```

No debe importarse en componentes con `"use client"`.

## Realtime en React

Archivo:

```txt
components/orders-realtime.jsx
```

La logica principal esta en:

```txt
useOrdersRealtime()
```

Ese hook hace tres cosas:

1. Carga la lista inicial desde `orders`.
2. Abre una suscripcion Realtime a `public.orders`.
3. Limpia el canal al desmontar el componente.

Consulta inicial:

```js
supabaseBrowser
  .from("orders")
  .select("id,status,amount,created_at")
  .order("created_at", { ascending: false });
```

Suscripcion:

```js
supabaseBrowser
  .channel("public:orders")
  .on(
    "postgres_changes",
    { event: "*", schema: "public", table: "orders" },
    (payload) => setOrders((orders) => applyRealtimeChange(orders, payload)),
  )
  .subscribe();
```

`event: "*"` escucha:

```txt
INSERT
UPDATE
DELETE
```

Limpieza:

```js
supabaseBrowser.removeChannel(channel);
```

Evita listeners duplicados al navegar o desmontar el componente.

## Como se actualiza la UI

Funcion:

```txt
applyRealtimeChange()
```

Tambien esta en `components/orders-realtime.jsx`.

Reglas:

- `DELETE`: quita del estado la fila cuyo `id` viene en `payload.old`.
- `INSERT`: agrega `payload.new`.
- `UPDATE`: reemplaza la fila antigua por `payload.new`.
- al final ordena por `created_at` descendente.

React vuelve a pintar la tabla automaticamente porque cambia el estado `orders`.

## UI actual

El componente esta dividido para que sea mas legible:

```txt
OrdersRealtime
useOrdersRealtime
Header
Alert
OrdersTable
OrderRow
CheckoutPanel
```

`OrdersRealtime` coordina la pantalla.

`useOrdersRealtime` contiene la logica de datos y suscripcion.

`OrdersTable` y `OrderRow` solo pintan pedidos.

`CheckoutPanel` llama a la API de Stripe.

## Stripe y cambios en `orders`

Archivo:

```txt
app/api/stripe/checkout/route.js
```

Flujo:

1. El usuario pulsa `Crear sesion`.
2. El navegador llama a `POST /api/stripe/checkout`.
3. La route crea un pedido con `checkout_pending`.
4. La route crea una Checkout Session en Stripe.
5. Si Stripe responde bien, actualiza el pedido a `checkout_created`.
6. Devuelve al cliente `orderId` y `url`.

Los pasos 3 y 5 modifican `orders`, por eso tambien disparan Realtime.

La route esta organizada en helpers:

```txt
jsonError
getSafeAmount
readRequestBody
buildCheckoutBody
createPendingOrder
createStripeSession
updateOrderStatus
```

`STRIPE_SECRET_KEY` solo se usa dentro de esta route de servidor y nunca se envia al frontend.

## Flujo completo

1. El usuario abre `/`.
2. `useOrdersRealtime()` carga pedidos actuales.
3. El hook se suscribe a cambios de `public.orders`.
4. Alguien inserta, actualiza o borra una fila.
5. Supabase envia un `payload` Realtime.
6. `applyRealtimeChange()` actualiza el estado local.
7. La tabla cambia sin recargar la pagina.

## Donde se generan cambios

Desde SQL o Supabase Studio:

```sql
insert into public.orders (status, amount)
values ('manual_test', 1299);
```

Desde la app:

```txt
POST /api/stripe/checkout
```

Ambos caminos modifican `public.orders` y pueden disparar Realtime.

## Como probar Realtime

Con la app abierta, ejecuta:

```sql
insert into public.orders (status, amount)
values ('realtime_test', 500);
```

La fila debe aparecer sin refrescar.

Luego:

```sql
update public.orders
set status = 'updated_from_sql'
where status = 'realtime_test';
```

La fila debe cambiar en pantalla.

Luego:

```sql
delete from public.orders
where status = 'updated_from_sql';
```

La fila debe desaparecer.

## Idea clave

Realtime no guarda datos por si mismo.

Los datos se guardan en Postgres con `INSERT`, `UPDATE` o `DELETE`. Realtime solo avisa al navegador de esos cambios para que React actualice la UI sin recargar.
