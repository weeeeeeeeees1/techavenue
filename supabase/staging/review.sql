-- Read-only operator queue. Age alone never authorizes a release.
select p.numero_orden, p.metodo_pago, p.estado,
       min(r.creada) as primera_reserva, now() - min(r.creada) as antiguedad,
       sum(r.cantidad) as unidades_retenidas, p.onvo_sesion is not null as sesion_conciliada
from public.reservas_checkout r
join public.pedidos p on p.reserva_ref = r.referencia
where r.liberada is null
group by p.reserva_ref, p.numero_orden, p.metodo_pago, p.estado, p.onvo_sesion
order by primera_reserva;
