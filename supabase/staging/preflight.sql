-- Run after checkout.sql and recovery.sql on a disposable Supabase clone.
-- Read-only structural checks. Does not inspect customer rows or verify PostgREST.
do $$
declare
  t regclass;
  role_name text;
  col text;
begin
  foreach t in array array['public.pedidos'::regclass,'public.productos_catalogo'::regclass,
                           'public.reservas_checkout'::regclass,'public.enlaces_checkout'::regclass]
  loop
    if not (select relrowsecurity from pg_class where oid=t) then
      raise exception 'RLS disabled on %',t;
    end if;
    foreach role_name in array array['anon','authenticated'] loop
      if has_any_column_privilege(role_name,t,'INSERT,UPDATE')
         or has_table_privilege(role_name,t,'DELETE,TRUNCATE')
         or (t <> 'public.productos_catalogo'::regclass and has_any_column_privilege(role_name,t,'SELECT')) then
        raise exception 'Review grants for % on %',role_name,t;
      end if;
    end loop;
    if not has_table_privilege('service_role',t,'SELECT') then
      raise exception 'Missing service read on %',t;
    end if;
    if t <> 'public.productos_catalogo'::regclass and not has_table_privilege('service_role',t,'INSERT') then
      raise exception 'Missing service insert on %',t;
    end if;
  end loop;
  if has_column_privilege('service_role','public.reservas_checkout','liberada','UPDATE')
     or has_table_privilege('service_role','public.reservas_checkout','DELETE,TRUNCATE')
     or not has_column_privilege('service_role','public.reservas_checkout','motivo','UPDATE')
     or not has_table_privilege('service_role','public.pedidos','UPDATE') then
    raise exception 'Unexpected service write permissions';
  end if;
  foreach col in array array['numero_orden','reserva_ref','checkout_intento','onvo_sesion'] loop
    if not exists (
      select from pg_index i join pg_attribute a on a.attrelid=i.indrelid and a.attnum=i.indkey[0]
      where i.indrelid='public.pedidos'::regclass and a.attname=col and i.indisunique
        and i.indisvalid and i.indnkeyatts=1 and i.indpred is null
    ) then raise exception 'Missing unique key on %',col; end if;
  end loop;
  if not exists (select from information_schema.columns where table_schema='public' and table_name='pedidos'
    and column_name='productos' and data_type in ('json','jsonb'))
    or not exists (select from information_schema.columns where table_schema='public' and table_name='pedidos'
    and column_name='total' and data_type in ('integer','bigint','numeric')) then
    raise exception 'Check order JSON and CRC amount types';
  end if;
  if (select count(*) from pg_trigger where tgrelid='public.pedidos'::regclass
      and tgname in ('reservar_checkout','proteger_checkout') and tgenabled in ('O','A')) <> 2 then
    raise exception 'Checkout triggers unavailable';
  end if;
end $$;
