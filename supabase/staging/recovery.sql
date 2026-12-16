-- Disposable staging only, after checkout.sql. Keep bearer URLs out of pedidos.
begin;
create table public.enlaces_checkout (
  referencia uuid primary key references public.pedidos(reserva_ref),
  url text not null check (url like 'https://%'),
  creada timestamptz not null default now()
);
alter table public.enlaces_checkout enable row level security;
revoke all on public.enlaces_checkout from public, anon, authenticated, service_role;
grant select, insert on public.enlaces_checkout to service_role;
commit;
