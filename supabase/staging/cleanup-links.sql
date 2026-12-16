-- Staging owner only. Removing local URLs does not cancel provider sessions.
-- Run review.sql first. Never infer release eligibility from a missing URL.
with borrados as (
  delete from public.enlaces_checkout e
  where e.creada <= now() - interval '15 minutes'
     or exists (
       select 1 from public.reservas_checkout r
       where r.referencia = e.referencia and r.liberada is not null
     )
  returning 1
)
select count(*)::int as enlaces_eliminados from borrados;
