-- Formulario nuevo (2 pantallas) y tope de envíos.
-- Correr una sola vez en el SQL editor de Supabase, ANTES de deployar.
-- No toca los datos que ya existen: solo agrega.

-- ------------------------------------------------------------
-- 1. Datos nuevos de la empresa
-- ------------------------------------------------------------
-- `perfil` guarda lo que la empresa declara de su negocio y es lo único que,
-- junto al nombre y al sitio, llega a Claude. El WhatsApp y el rol son de la
-- PERSONA: van en columnas aparte para que no viajen nunca al análisis.
alter table public.companies
  add column if not exists perfil jsonb,
  add column if not exists contact_whatsapp text,
  add column if not exists contact_rol text;

comment on column public.companies.perfil is
  'Declarado en el formulario: red, zona, facturacion, equipo, cierre, inversion. null = diagnóstico interno o anterior a este formulario.';

-- ------------------------------------------------------------
-- 2. Tope de envíos
-- ------------------------------------------------------------
-- Cada envío dispara un análisis que cuesta plata. Se guarda una huella de la
-- IP (hash con clave), nunca la IP, y se borra a las 48 horas.
create table if not exists public.form_intentos (
  id bigint generated always as identity primary key,
  huella text not null,
  created_at timestamptz not null default now()
);

create index if not exists form_intentos_huella_idx
  on public.form_intentos (huella, created_at);

-- RLS activo y sin policies: solo la usa el servidor.
alter table public.form_intentos enable row level security;
revoke all on public.form_intentos from anon, authenticated;

-- Cuenta y anota en un solo paso, para que muchos envíos a la vez no pasen el
-- tope entre la cuenta y la escritura. Devuelve 'ok', 'ip' o 'dia'.
create or replace function public.registrar_intento_form(
  p_huella text,
  p_max_hora integer,
  p_max_dia integer
)
returns text
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('form_intentos'));

  delete from public.form_intentos where created_at < now() - interval '48 hours';

  if (select count(*) from public.form_intentos
      where huella = p_huella and created_at > now() - interval '1 hour') >= p_max_hora then
    return 'ip';
  end if;

  if (select count(*) from public.diagnostics
      where origen = 'formulario' and created_at > now() - interval '24 hours') >= p_max_dia then
    return 'dia';
  end if;

  insert into public.form_intentos (huella) values (p_huella);
  return 'ok';
end;
$$;

revoke all on function public.registrar_intento_form(text, integer, integer) from public, anon, authenticated;
grant execute on function public.registrar_intento_form(text, integer, integer) to service_role;
grant select, insert, delete on public.form_intentos to service_role;
