-- Read-only operator queue. Age alone never authorizes a release.
select p.numero_orden, p.metodo_pago, p.estado,
       min(r.creada) as primera_reserva, now() - min(r.creada) as antiguedad,
       sum(r.cantidad) as unidades_retenidas, p.onvo_sesion is not null as sesion_conciliada,
       case
         when p.onvo_sesion is not null or p.estado = 'pago_verificado' then 'revisar_despacho'
         when p.metodo_pago = 'onvo' and p.estado = 'pendiente_pago' then
           case
             when e.creada is null and min(r.creada) <= now() - interval '15 minutes' then 'sin_enlace'
             when e.creada <= now() - interval '15 minutes' then 'recuperacion_vencida'
             else 'en_espera'
           end
         when p.metodo_pago = 'anticipado' and p.estado = 'recibido' then 'revisar_transferencia'
         else 'revision_manual'
       end as accion
from public.reservas_checkout r
join public.pedidos p on p.reserva_ref = r.referencia
left join public.enlaces_checkout e on e.referencia = p.reserva_ref
where r.liberada is null
group by p.reserva_ref, p.numero_orden, p.metodo_pago, p.estado, p.onvo_sesion, e.creada
order by primera_reserva;
