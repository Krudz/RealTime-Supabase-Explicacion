create extension if not exists pgcrypto with schema extensions;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'pending',
  amount integer not null check (amount >= 0),
  created_at timestamptz not null default now()
);

alter table public.orders enable row level security;

drop policy if exists "Orders are readable by clients" on public.orders;
create policy "Orders are readable by clients"
  on public.orders
  for select
  to anon, authenticated
  using (true);

grant usage on schema public to anon, authenticated, service_role;
grant select on public.orders to anon, authenticated;
grant all on public.orders to service_role;

-- Full row images let Realtime send enough data for UPDATE and DELETE events.
alter table public.orders replica identity full;

do $$
begin
  if not exists (
    select 1
    from pg_publication
    where pubname = 'supabase_realtime'
  ) then
    create publication supabase_realtime;
  end if;

  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;
end $$;
