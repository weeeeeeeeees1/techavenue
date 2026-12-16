-- Owner only, disposable staging. Bind order number, reservation UUID and
-- evidence reference after independently verifying every link is unpayable.
with locked as materialized (
  select reserva_ref from public.pedidos
  where numero_orden = $1 and reserva_ref = $2::uuid
    and metodo_pago = 'onvo' and estado = 'pendiente_pago'
    and onvo_sesion is null
  for update
)
update public.reservas_checkout r
set liberada = statement_timestamp(), motivo = $3::text
from locked
where r.referencia = locked.reserva_ref and r.liberada is null
  and $3::text ~ '[^[:space:]]'
returning r.producto, r.cantidad;
