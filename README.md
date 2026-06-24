# Supabase Realtime + Stripe test

Next.js example with a live `orders` table powered by Supabase Realtime and a server-only Stripe Checkout Session route.

## Local setup

Create `.env.local` with these keys:

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
SUPABASE_SERVICE_ROLE_KEY=
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=
STRIPE_SECRET_KEY=
```

Run Supabase locally and apply the migration:

```bash
supabase start
supabase db reset
```

Start Next.js:

```bash
npm run dev
```

Open `http://localhost:3000`. Inserts, updates and deletes on `public.orders` are reflected in the UI through the Realtime channel.

## Files

- `lib/supabase/client.js` creates the browser Supabase client with `NEXT_PUBLIC_*` variables.
- `lib/supabase/admin.js` creates the server admin client with `SUPABASE_SERVICE_ROLE_KEY`.
- `components/orders-realtime.jsx` loads the initial rows and subscribes to `INSERT`, `UPDATE` and `DELETE` changes.
- `app/api/stripe/checkout/route.js` creates a Stripe Checkout Session using `STRIPE_SECRET_KEY` only on the server.
- `supabase/migrations/20260624234000_create_orders_realtime.sql` creates `orders` and adds it to `supabase_realtime`.

## Vercel

Add these variables in Project Settings -> Environment Variables:

```bash
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
SUPABASE_SERVICE_ROLE_KEY
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
STRIPE_SECRET_KEY
```

Only the `NEXT_PUBLIC_*` values are bundled for the browser. The service role and Stripe secret keys stay in server code and Vercel server runtime.

## Troubleshooting

If local Stripe calls fail with `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, Node cannot verify the TLS certificate chain on your machine. On Windows, try starting the dev server with system certificates enabled:

```powershell
$env:NODE_OPTIONS="--use-system-ca"
npm.cmd run dev
```
