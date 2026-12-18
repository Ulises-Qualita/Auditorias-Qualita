-- Pago con Mercado Pago antes del formulario.
-- Correr una sola vez en el SQL editor de Supabase, ANTES de deployar.

-- 1. Los pagos. `id` viaja a Mercado Pago como referencia; `codigo` es el que
--    abre el formulario y solo lo conoce quien paga.
create table if not exists public.pagos (
  id uuid primary key default gen_random_uuid(),
  codigo uuid not null unique default gen_random_uuid(),
  email text not null,
  monto integer not null check (monto > 0),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'pagado', 'devuelto')),
  mp_payment_id text unique,
  created_at timestamptz not null default now(),
  pagado_en timestamptz,
  -- Cuándo salió el mail con el link al formulario.
  aviso_enviado_en timestamptz,
  -- Cuándo se completó el formulario: un pago, una auditoría.
  usado_en timestamptz,
  -- Cuándo se relanzó solo un análisis que falló. Se hace una única vez.
  reintentado_en timestamptz,
  diagnostic_id uuid references public.diagnostics (id) on delete set null
);

create index if not exists pagos_diagnostic_idx on public.pagos (diagnostic_id);

-- Solo escribe el servidor. El equipo puede leer desde la consola.
alter table public.pagos enable row level security;
revoke all on public.pagos from anon, authenticated;
grant select, insert, update, delete on public.pagos to service_role;
grant select on public.pagos to authenticated;
drop policy if exists "equipo lee pagos" on public.pagos;
create policy "equipo lee pagos" on public.pagos
  for select to authenticated
  using (lower(coalesce(auth.jwt() ->> 'email', '')) like '%@qualita.studio');

-- 2. Se va "1 diagnóstico por email": ahora el límite es el pago, y alguien
--    puede comprar dos auditorías con el mismo mail. Borra el índice (o la
--    restricción) única sobre el email, se llame como se llame.
do $$
declare
  i record;
begin
  for i in
    select c.relname as indice, con.conname as restriccion
    from pg_index x
    join pg_class c on c.oid = x.indexrelid
    left join pg_constraint con on con.conindid = x.indexrelid and con.contype = 'u'
    where x.indrelid = 'public.companies'::regclass
      and x.indisunique and not x.indisprimary
      and pg_get_indexdef(x.indexrelid) like '%contact_email%'
  loop
    if i.restriccion is not null then
      execute format('alter table public.companies drop constraint %I', i.restriccion);
    else
      execute format('drop index public.%I', i.indice);
    end if;
  end loop;
end;
$$;
