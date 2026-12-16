-- Staging only. Requires the existing pedidos and productos_catalogo tables.
begin;
alter table public.pedidos add column reserva_ref uuid,
  add column onvo_sesion text unique,
  add column checkout_intento uuid unique,
  add constraint checkout_completo check ((checkout_intento is null) = (reserva_ref is null));
create unique index pedidos_reserva_ref on public.pedidos(reserva_ref);
create table public.reservas_checkout (
  referencia uuid references public.pedidos(reserva_ref),
  producto bigint not null,
  cantidad integer not null check (cantidad > 0),
  creada timestamptz not null default now(),
  liberada timestamptz,
  motivo text,
  primary key (referencia, producto),
  check ((liberada is null and motivo is null) or
         (liberada is not null and motivo is not null and length(trim(motivo)) > 0))
);
create index reservas_activas on public.reservas_checkout(producto) where liberada is null;
alter table public.reservas_checkout enable row level security;
revoke all on public.reservas_checkout from public, anon, authenticated, service_role;
-- FOR UPDATE needs update privilege on at least one column. Only the owner can release stock.
grant select, insert, update (motivo) on public.reservas_checkout to service_role;

create function public.reservar_checkout() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  linea record;
  disponible bigint;
  precio_actual bigint;
  suma numeric := 0;
begin
  if new.reserva_ref is null then return new; end if;
  if current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'Requires read committed';
  end if;
  for linea in
    select * from jsonb_to_recordset(new.productos::jsonb)
      as p(id bigint, cantidad integer, precio bigint) order by id
  loop
    select stock, precio into disponible, precio_actual
      from public.productos_catalogo where id = linea.id for update;
    -- Separate statement after acquiring the lock sees the previous commit.
    select disponible - coalesce(sum(cantidad),0) into disponible
      from public.reservas_checkout where producto = linea.id and liberada is null;
    if disponible is null or linea.cantidad is null or linea.cantidad <= 0
      or disponible < linea.cantidad or precio_actual is null or precio_actual <= 0
      or precio_actual is distinct from linea.precio then
      raise sqlstate 'PT409' using message = 'Catalog changed';
    end if;
    insert into public.reservas_checkout(referencia, producto, cantidad)
      values (new.reserva_ref, linea.id, linea.cantidad);
    suma := suma + linea.cantidad * precio_actual;
  end loop;
  if suma <= 0 or suma is distinct from new.total::numeric then
    raise sqlstate 'PT409' using message = 'Invalid total';
  end if;
  return new;
end $$;
create trigger reservar_checkout after insert on public.pedidos
  for each row execute function public.reservar_checkout();

create function public.proteger_checkout() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.reserva_ref is distinct from old.reserva_ref or new.checkout_intento is distinct from old.checkout_intento then raise exception 'Immutable reference'; end if;
  if old.reserva_ref is null then return new; end if;
  if new.total is distinct from old.total or new.metodo_pago is distinct from old.metodo_pago
    or new.numero_orden is distinct from old.numero_orden
    or new.productos::jsonb is distinct from old.productos::jsonb then
    raise exception 'Immutable checkout';
  end if;
  if old.metodo_pago = 'onvo' then
    if old.onvo_sesion is null then
      if new.estado is distinct from old.estado or new.onvo_sesion is not null then
        perform 1 from public.reservas_checkout where referencia = old.reserva_ref for update;
        if not found or old.estado is distinct from 'pendiente_pago'
          or new.estado is distinct from 'pago_verificado'
          or nullif(trim(new.onvo_sesion),'') is null
          or exists (select from public.reservas_checkout where referencia = old.reserva_ref and liberada is not null)
        then raise sqlstate 'PT409' using message = 'Payment review required'; end if;
      end if;
    elsif new.onvo_sesion is distinct from old.onvo_sesion or new.estado = 'pendiente_pago' then
      raise exception 'Immutable payment';
    end if;
  end if;
  return new;
end $$;
create trigger proteger_checkout before update on public.pedidos
  for each row execute function public.proteger_checkout();
commit;
